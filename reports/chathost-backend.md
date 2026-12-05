# Chathost Backend — implementation report

## Result

Implemented additive inbox migration 0003 and the backend-only unified messaging pipeline. The running 	sx watch server on port 3000 reloaded the changes; GET / returned the existing dark-header ChatOST homepage. No homepage markup, widget UI, public assets, or .data/pglite access by tests was introduced by this task.

## Changes by requested item

1. Migration adds server-only channel_accounts with RLS deny policy, conversation inbox metadata, message direction/delivery/attachments/reply fields, and the partial unique external message index.
2. Meta adapter supports GET verification, raw-body X-Hub-Signature-256 HMAC, Messenger/Instagram payloads, and Graph API sends. Zalo adapter supports parse/signature/send; signature implementation is explicitly TODO-marked as assuming the exact raw JSON body bytes are the documented data value. Web adapter is MOCK and logs sends.
3. Web chat, external channel webhooks, and dev simulator call the same inbound pipeline. It transactionally upserts conversation and idempotently inserts inbound messages, updates unread/preview/time only when insert succeeds, broadcasts SSE events, and runs the existing AI agent only in AI mode. AI/staff responses persist and send through the channel adapter.
4. Staff API is under /api/v1/inbox, checks X-Staff-Token, supports list/search/filter/cursor, paged messages, staff replies, takeover/release/read and authenticated SSE with 25-second heartbeats. Production startup requires STAFF_TOKEN; dev defaults to demo-staff.
5. Dev-only simulator accepts Messenger/Instagram/Zalo/Web events through the real pipeline. Startup seeds eight demo conversations over Messenger, Instagram, Zalo and Web with unread examples, a human takeover example, and a reservation link.
6. README and .env.example document credentials, local HTTPS tunnel use, Meta app review and Zalo OA verification, and the dev/production staff token behavior.
7. Added 	ests/channels.test.ts; tests call Fastify inject and PGlite memory mode. Covered Meta handshake/bad HMAC/valid Messenger + Instagram/idempotency, Zalo signature and parse, simulation/list/unread/staff send/takeover/release, auth, SSE, AI mode, and production simulator removal.

## Verification

- 
pm.cmd run typecheck — exit 0.
- 
pm.cmd test — exit 0; 3 test files, 19 tests passed: database.test.ts (5), channels.test.ts (5), outes.test.ts (9). All test databases use initDb({memory:true}).
- 
pm.cmd run build:widget — exit 0; public/widget.js 8.07 kB (3.66 kB gzip).
- Existing dev server: GET http://localhost:3000/ returned HTTP 200 and the existing homepage.
- Live three-channel smoke (PowerShell Invoke-RestMethod against localhost:3000; dev staff token):

`json
{"simulated":[{"channel":"messenger","conversation_id":"72b0ddaf-ee0e-4165-9c14-8174fa3cf699"},{"channel":"instagram","conversation_id":"81c8a864-987a-4558-9948-8fe6a93f763a"},{"channel":"zalo","conversation_id":"203e5cde-4779-4c05-9930-1e3299035012"}],"listed":[{"unread":1,"channel":"zalo","name":"Final Zalo"},{"unread":1,"channel":"instagram","name":"Final Instagram"},{"unread":1,"channel":"messenger","name":"Final Messenger"}],"staff_reply":"sent","takeover":"human","release":"ai"}
`

## Important source content

### supabase/migrations/0003_inbox.sql

`sql
begin;

create table public.channel_accounts (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  channel text not null check (channel in ('messenger','instagram','zalo')),
  external_account_id text not null,
  display_name text not null,
  access_token text,
  app_secret text,
  verify_token text,
  status text not null default 'active' check (status in ('active','disabled')),
  created_at timestamptz not null default now(),
  unique(channel, external_account_id)
);
alter table public.channel_accounts enable row level security;
create policy channel_accounts_deny_authenticated on public.channel_accounts
  for all to authenticated using (false) with check (false);

alter table public.conversations
  add column channel_account_id uuid references public.channel_accounts(id) on delete set null,
  add column guest_display_name text,
  add column guest_avatar_url text,
  add column last_message_preview text,
  add column unread_count integer not null default 0 check (unread_count >= 0),
  add column last_read_at timestamptz;
create index conversations_inbox_order_idx on public.conversations(property_id,last_message_at desc,id);

alter table public.messages
  add column direction text not null default 'in' check (direction in ('in','out')),
  add column external_message_id text,
  add column delivery_status text not null default 'sent' check (delivery_status in ('queued','sent','delivered','read','failed')),
  add column error text,
  add column attachments jsonb not null default '[]'::jsonb,
  add column sender_name text,
  add column reply_to_message_id bigint references public.messages(id) on delete set null;
create unique index messages_external_idempotency_idx
  on public.messages(conversation_id,external_message_id) where external_message_id is not null;
create index messages_inbox_order_idx on public.messages(conversation_id,created_at desc,id desc);

commit;

`

### src/channels/pipeline.ts

`	s
import {randomUUID} from 'node:crypto';
import {query,transaction} from '../db.js';
import {providerAgent,mockAgent} from '../services/agent.js';
import {MetaAdapter} from './meta.js';
import {ZaloAdapter} from './zalo.js';
import {WebAdapter} from './web.js';
import {broadcast} from './events.js';
import type {ChannelAccount,ChannelAdapter,ChannelName,NormalizedInbound} from './types.js';

const adapters:Record<ChannelName,ChannelAdapter>={messenger:new MetaAdapter('messenger'),instagram:new MetaAdapter('instagram'),zalo:new ZaloAdapter(),web:new WebAdapter()};
export function adapterFor(channel:ChannelName){return adapters[channel];}

export async function processInbound(event:NormalizedInbound){
 const conversation=await transaction(async run=>{
  const c=await run<any>(`insert into public.conversations(property_id,channel,channel_account_id,external_user_id,guest_display_name,guest_avatar_url,last_message_preview,last_message_at)
    values($1,$2,$3,$4,$5,$6,$7,coalesce($8,now()))
    on conflict(property_id,channel,external_user_id) do nothing
    returning id,property_id,channel,channel_account_id,external_user_id,mode,guest_display_name,guest_avatar_url,unread_count`,[event.propertyId,event.channel,event.channelAccountId,event.externalUserId,event.senderName,event.avatarUrl,event.text.slice(0,500),event.createdAt??null]);
  const conv=c.rows[0]??(await run<any>(`select id,property_id,channel,channel_account_id,external_user_id,mode,guest_display_name,guest_avatar_url,unread_count from public.conversations where property_id=$1 and channel=$2 and external_user_id=$3`,[event.propertyId,event.channel,event.externalUserId])).rows[0];
  const inserted=await run<any>(`insert into public.messages(conversation_id,role,content,direction,external_message_id,delivery_status,attachments,sender_name,reply_to_message_id,created_at)
    values($1,'guest',$2,'in',$3,'delivered',$4::jsonb,$5,null,coalesce($6,now())) on conflict do nothing returning id,conversation_id,role,content,direction,external_message_id,delivery_status,attachments,sender_name,created_at`,[conv.id,event.text,event.externalMessageId,JSON.stringify(event.attachments||[]),event.senderName,event.createdAt??null]);
  if(!inserted.rows[0])return {conversation:conv,message:null,duplicate:true};
  const update=await run<any>(`update public.conversations set unread_count=unread_count+1,last_message_preview=$2,last_message_at=coalesce($3,now()),channel_account_id=coalesce($4,channel_account_id),guest_display_name=coalesce($5,guest_display_name),guest_avatar_url=coalesce($6,guest_avatar_url) where id=$1 returning id,property_id,channel,channel_account_id,external_user_id,mode,guest_display_name,guest_avatar_url,unread_count,last_message_preview,last_message_at`,[conv.id,event.text.slice(0,500),event.createdAt??null,event.channelAccountId,event.senderName,event.avatarUrl]);
  return {conversation:update.rows[0],message:inserted.rows[0],duplicate:false};
 });
 if(conversation.duplicate)return {...conversation,aiReply:null,action:{type:'NONE'}};
 broadcast('message.created',conversation.message);broadcast('conversation.updated',conversation.conversation);
 if(conversation.conversation.mode!=='ai'||!event.text.trim())return {...conversation,aiReply:null,action:{type:'NONE'}};
 const property=(await query<any>('select * from public.properties where id=$1',[event.propertyId])).rows[0];
 try{
  const context:any={property,conversation_id:conversation.conversation.id,actionFromTools:null,createPaymentLink:async(id:string)=>{const {createPaymentLink}=await import('../services/payments.js');return createPaymentLink(property.id,id);}};
  const result=await (process.env.ANTHROPIC_API_KEY||process.env.OPENAI_API_KEY||process.env.GEMINI_API_KEY?providerAgent:mockAgent)(event.text,context);
  const action=result.action||context.actionFromTools||{type:'NONE'};
  const outbound=await sendOutbound(conversation.conversation,result.content,'ai',null);
  return {...conversation,aiReply:outbound,action};
 }catch(error:any){console.error('Inbox AI reply failed',error);return {...conversation,aiReply:null,action:{type:'NONE'},error:error.message};}
}

export async function sendOutbound(conversation:any,text:string,role:'ai'|'staff',replyToMessageId:number|null){
 const queued=await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name,reply_to_message_id)
  values($1,$2,$3,'out','queued','[]'::jsonb,$4,$5) returning id,conversation_id,role,content,direction,external_message_id,delivery_status,attachments,sender_name,reply_to_message_id,created_at`,[conversation.id,role,text,role==='staff'?'Lễ tân':null,replyToMessageId]);
 const account=conversation.channel_account_id?(await query<any>('select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status=\'active\'',[conversation.channel_account_id])).rows[0] as ChannelAccount|undefined:undefined;
 const adapter=adapters[conversation.channel as ChannelName];
 const result=await adapter.send({...conversation,channel_account:account},text);
 const saved=await query<any>(`update public.messages set external_message_id=$2,delivery_status=$3,error=$4 where id=$1 returning id,conversation_id,role,content,direction,external_message_id,delivery_status,error,attachments,sender_name,reply_to_message_id,created_at`,[queued.rows[0].id,result.externalMessageId??null,result.status,result.error??null]);
 const preview=String(text).slice(0,500);
 const updated=await query<any>(`update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at`,[conversation.id,preview]);
 broadcast('message.created',saved.rows[0]);broadcast('message.updated',saved.rows[0]);broadcast('conversation.updated',updated.rows[0]);
 return saved.rows[0];
}

export async function processChannelWebhook(adapter:ChannelAdapter,req:any,accounts:ChannelAccount[]){
 const outputs=[];
 for(const account of accounts){if(!await adapter.verify(req,account))throw new Error('Invalid channel webhook signature');for(const event of adapter.parseWebhook(req,account))outputs.push(await processInbound(event));}
 return outputs;
}

export function mockInbound(propertyId:string,event:Partial<NormalizedInbound>&Pick<NormalizedInbound,'channel'|'externalUserId'|'text'>){
 return processInbound({propertyId,channel:event.channel,channelAccountId:event.channelAccountId??null,externalUserId:event.externalUserId,text:event.text,externalMessageId:event.externalMessageId??`dev-${randomUUID()}`,senderName:event.senderName??'Khách demo',avatarUrl:event.avatarUrl??null,attachments:event.attachments??[],replyToExternalId:event.replyToExternalId??null,createdAt:new Date()});
}

`

### src/channels/meta.ts

`	s
import {createHmac,timingSafeEqual} from 'node:crypto';
import {query} from '../db.js';
import type {ChannelAccount,ChannelAdapter,NormalizedInbound} from './types.js';

function safeEqualHex(left:string,right:string){try{const a=Buffer.from(left,'hex'),b=Buffer.from(right,'hex');return a.length===b.length&&timingSafeEqual(a,b);}catch{return false;}}
export function metaSignature(rawBody:string,appSecret:string){return createHmac('sha256',appSecret).update(rawBody,'utf8').digest('hex');}

export class MetaAdapter implements ChannelAdapter {
  readonly channel:'messenger'|'instagram';
  constructor(channel:'messenger'|'instagram'){this.channel=channel;}
  async verify(req:any,account:ChannelAccount){
    const signature=String(req.headers?.['x-hub-signature-256']||'');
    const match=signature.match(/^sha256=([a-f0-9]{64})$/i);
    const raw=String(req.rawBody??'');
    if(!match||!account.app_secret||!raw)return false;
    return safeEqualHex(metaSignature(raw,account.app_secret),match[1]);
  }
  parseWebhook(req:any,account:ChannelAccount):NormalizedInbound[]{
    const body=req.body||{};const out:NormalizedInbound[]=[];
    if(!['page','instagram'].includes(body.object))return out;
    for(const entry of body.entry||[]){
      if(String(entry.id)!==String(account.external_account_id))continue;
      for(const event of entry.messaging||[]){
        if(event.message?.is_echo||!event.message)continue;
        const message=event.message;
        out.push({propertyId:account.property_id,channel:this.channel,channelAccountId:account.id,externalUserId:String(event.sender?.id||''),externalMessageId:message.mid?String(message.mid):null,text:String(message.text||''),senderName:event.sender?.name||null,avatarUrl:event.sender?.profile_pic||null,attachments:(message.attachments||[]).map((a:any)=>({type:a.type,url:a.payload?.url,payload:a.payload})),replyToExternalId:message.reply_to?.mid||null,createdAt:event.timestamp?new Date(Number(event.timestamp)):undefined});
      }
    }
    return out.filter(e=>e.externalUserId);
  }
  async send(conversation:any,text:string){
    const account=conversation.channel_account as ChannelAccount|undefined;
    if(!account?.access_token){console.info(`[MOCK ${this.channel}] -> ${conversation.external_user_id}: ${text}`);return {status:'sent' as const};}
    const version=process.env.META_GRAPH_VERSION||'v27.0';
    const host=this.channel==='instagram'&&process.env.INSTAGRAM_API_HOST==='graph.instagram.com'?'https://graph.instagram.com':'https://graph.facebook.com';
    try{const response=await fetch(`${host}/${version}/${account.external_account_id}/messages?access_token=${encodeURIComponent(account.access_token)}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({recipient:{id:conversation.external_user_id},messaging_type:'RESPONSE',message:{text}})});const data:any=await response.json();if(!response.ok)throw new Error(data.error?.message||`Meta HTTP ${response.status}`);return {status:'sent' as const,externalMessageId:data.message_id};}
    catch(error:any){return {status:'failed' as const,error:error.message};}
  }
}

export async function verifyMetaHandshake(queryParams:any){
  if(queryParams['hub.mode']!=='subscribe'||!queryParams['hub.verify_token']||!queryParams['hub.challenge'])return null;
  const matches=await query<any>(`select id from public.channel_accounts where channel in ('messenger','instagram') and status='active' and verify_token=$1 limit 1`,[String(queryParams['hub.verify_token'])]);
  return matches.rows.length?String(queryParams['hub.challenge']):null;
}
export async function metaAccounts(body:any){
 const objectChannel=body?.object==='instagram'?'instagram':'messenger';const ids=[...new Set((body?.entry||[]).map((e:any)=>String(e.id)))];if(!ids.length)return [];
 return (await query<ChannelAccount>(`select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where channel=$1 and external_account_id=any($2::text[]) and status='active'`,[objectChannel,ids])).rows;
}

`

## Other files

Added src/channels/{types,meta,zalo,web,events,pipeline}.ts, src/routes/{inbox,channels}.ts, and 	ests/channels.test.ts. Updated src/db.ts migration registry, src/routes/api.ts web chat pipeline entrypoint, minimal src/server.ts wiring/raw-body parser/production token check/demo seed, README.md, and .env.example.

## Known follow-up

Before enabling Zalo in production, validate X-ZEvent-Signature canonicalization against a real OA webhook since the current formula is deliberately marked as an assumption. Real platform delivery also requires credentials, platform setup, and a public HTTPS webhook URL.
