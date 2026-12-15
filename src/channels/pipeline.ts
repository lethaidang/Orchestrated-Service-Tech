import {randomUUID} from 'node:crypto';
import {query,transaction} from '../db.js';
import {providerAgent,mockAgent} from '../services/agent.js';
import {MetaAdapter} from './meta.js';
import {ZaloAdapter} from './zalo.js';
import {WebAdapter} from './web.js';
import {broadcast} from './events.js';
import {extractProfile,mergeProfile,getProfile,missingProfile,storeImage,profilePayload,ensureProfile,guestLanguage} from '../services/profile.js';
import {guestQuestions} from '../services/agent.js';
import {refreshSummary} from '../services/summary.js';
import {findMedia} from '../services/media.js';
import {transcribePending} from '../services/transcribe.js';
import {extractFromChat,COUNTRY_CODES} from '../services/extract.js';
import {loadHistory,roomTypes} from '../services/reception.js';
import {inferDates} from '../services/agent.js';
import {findPhone} from '../services/profile.js';
import {detectGuestLanguage} from '../services/profile.js';
import {translateMessageInBackground} from '../services/translation.js';
import type {ChannelAccount,ChannelAdapter,ChannelName,NormalizedInbound} from './types.js';

const adapters:Record<ChannelName,ChannelAdapter>={messenger:new MetaAdapter('messenger'),instagram:new MetaAdapter('instagram'),zalo:new ZaloAdapter(),web:new WebAdapter(),telegram:new WebAdapter('telegram')};
export const STAFF_PAUSE_MINUTES=10;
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
 translateMessageInBackground(conversation.message,detectGuestLanguage(event.text));
 if(conversation.conversation.mode==='human'||/* hội thoại cũ còn mode 'review' (đã bỏ chế độ nháp) → AI trả lời như bình thường */(!event.text.trim()&&!(event.attachments||[]).length))return {...conversation,aiReply:null,action:{type:'NONE'}};
 // Sau khi gửi QR, khách vẫn được AI tiếp tục trả lời. Tin nhân viên thường khác vẫn tạm dừng AI ngắn hạn.
 const depositSent=(await query<any>("select 1 from public.orders where conversation_id=$1 and qr_sent_at is not null limit 1",[conversation.conversation.id])).rows[0];
 if(!depositSent&&(await query<any>(`select 1 from public.messages where conversation_id=$1 and role='staff' and created_at>now()-interval '${STAFF_PAUSE_MINUTES} minutes' limit 1`,[conversation.conversation.id])).rows[0])return {...conversation,aiReply:null,action:{type:'NONE'}};
 await ensureProfile(conversation.conversation.id,event.propertyId);
 const extracted=extractProfile(event.text);const lastOut=(await query<any>("select content from public.messages where conversation_id=$1 and role in ('ai','staff') and delivery_status is distinct from 'draft' order by created_at desc,id desc limit 1",[conversation.conversation.id])).rows[0]?.content||'';
 void extracted; // owner rule: details are written to the Tích Hợp panel only when staff press "Tích hợp" (POST /analyze)
 const property=(await query<any>('select * from public.properties where id=$1',[event.propertyId])).rows[0];
 try{
  property.services=(await query<any>('select name,price,unit from public.services where property_id=$1 and is_active',[property.id])).rows;
  const context:any={property,services:property.services,conversation_id:conversation.conversation.id,actionFromTools:null,createPaymentLink:async(id:string)=>{const {createPaymentLink}=await import('../services/payments.js');return createPaymentLink(property.id,id);}};
  const geminiKey=process.env.GEMINI_API_KEY||process.env.GCP_API_KEY;
 const result=await (process.env.ANTHROPIC_API_KEY||process.env.OPENAI_API_KEY||geminiKey?providerAgent:mockAgent)(event.text,context);
  const action=result.action||context.actionFromTools||{type:'NONE'};
  let replyText=result.content;const profile=await knownProfile(conversation.conversation.id);// AI tự hỏi thông tin còn thiếu theo lời dặn (chỉ khi khách đã quyết định đặt) — không gắn thêm câu hỏi ở đây.
  if(!String(replyText||'').trim())replyText=(await mockAgent(event.text,context)).content;
  const outbound=await sendOutbound(conversation.conversation,replyText,'ai',null);
  return {...conversation,aiReply:outbound,action};
 }catch(error:any){console.error('Inbox AI reply failed',error);try{const property=(await query<any>('select * from public.properties where id=$1',[event.propertyId])).rows[0];property.services=(await query<any>('select name,price,unit from public.services where property_id=$1 and is_active',[event.propertyId])).rows;const fallback=await mockAgent(event.text,{property,conversation_id:conversation.conversation.id});const content=fallback.content||'Dạ em xin lỗi, anh/chị chờ em kiểm tra lại thông tin rồi em trả lời ngay ạ.';const outbound=await sendOutbound(conversation.conversation,content,'ai',null);return {...conversation,aiReply:outbound,action:fallback.action||{type:'NONE'},error:error.message};}catch{return {...conversation,aiReply:null,action:{type:'NONE'},error:error.message};}}
}

export async function deliverDeposit(conversation:any,deposit:any,role:'ai'|'staff'='staff'){
 const claimed=await query<any>("update public.payments set deposit_sending_at=now() where id=$1 and (deposit_sending_at is null or deposit_sending_at<now()-interval '1 minute') returning id",[deposit.deposit_id]);if(!claimed.rows[0])throw Object.assign(new Error('Deposit already sent or sending'),{statusCode:409});
 try{const lang=await guestLanguage(conversation.id);const amount=Number(deposit.amount).toLocaleString('vi-VN')+' ₫';const guestName=String(deposit.guest_name||'').trim();let text;if(lang==='en'){text=`Hello${guestName?` ${guestName}`:''}, here is the deposit QR for ${amount}. Please include “${deposit.description}” in the transfer reference. The room is confirmed when the payment is received.`;}else if(lang==='ko'){text=`${guestName?guestName+'님, ':''}보증금 ${amount}에 대한 결제 QR을 보내드립니다. 이체 메모는 “${deposit.description}”로 입력해 주세요. 입금이 확인되면 예약이 확정됩니다.`;}else if(lang==='zh'){text=`${guestName?guestName+'，':''}这是您的押金二维码，金额 ${amount}。请在转账备注中填写“${deposit.description}”。收到付款后您的房间将被确认。`;}else{text=`Dạ${guestName?` ${guestName}`:' anh/chị'}, em gửi mã QR đặt cọc ${amount}.\n\nVui lòng quét QR và ghi đúng nội dung chuyển khoản: ${deposit.description}.\n\nSau khi ngân hàng xác nhận nhận tiền, nhân viên sẽ xác nhận giữ phòng và gửi thông tin đặt phòng tiếp theo cho anh/chị ạ.`;}let message:any;const imageMeta=deposit.image_url?await findMedia(String(deposit.image_url).split('/').at(-1)||''):null;const imageAttachment=imageMeta?{type:'image',url:deposit.image_url,name:imageMeta.original_filename,mime:imageMeta.mime,size:Number(imageMeta.byte_size)}:null;
  if(conversation.channel==='web'){const paymentAttachments=[{type:'payment',action:'DISPLAY_PAYMENT',qr_data_url:deposit.qr_data_url,checkout_url:deposit.checkout_url||null,image_url:deposit.image_url||null,amount:deposit.amount,description:deposit.description,bank:deposit.bank}];const saved=await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name) values($1,$2,$3,'out','sent',$4::jsonb,$5) returning id,conversation_id,role,content,direction,delivery_status,attachments,sender_name,created_at`,[conversation.id,'staff',text,JSON.stringify(paymentAttachments),'Nhân viên']);message=saved.rows[0];await query("update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1",[conversation.id,text.slice(0,500)]);broadcast('message.created',message);}
  else{const fullText=text+' '+(deposit.bank?.name||'')+' '+(deposit.bank?.account||'')+' '+(deposit.bank?.holder||'')+(deposit.checkout_url?' '+deposit.checkout_url:'');message=await sendOutbound(conversation,fullText,'staff',null);if(message.delivery_status==='failed')throw Object.assign(new Error(message.error||'Could not send deposit'),{statusCode:502});if(imageAttachment){const account=conversation.channel_account_id?(await query<any>("select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status='active'",[conversation.channel_account_id])).rows[0]:undefined;const adapter=adapters[conversation.channel as ChannelName] as any;const base=process.env.PUBLIC_BASE_URL||'http://localhost:3000',absolute=imageAttachment.url.startsWith('http')?imageAttachment.url:base+imageAttachment.url;let sent:any={status:'failed',error:'Adapter cannot send files'};if(typeof adapter?.sendAttachment==='function')sent=await adapter.sendAttachment({...conversation,channel_account:account},{url:absolute,name:imageAttachment.name,mime:imageAttachment.mime});else if(typeof adapter?.sendImage==='function'&&imageAttachment.mime.startsWith('image/'))sent=await adapter.sendImage({...conversation,channel_account:account},absolute);if(sent.status==='sent'){const image=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,external_message_id,attachments,sender_name) values($1,'staff','Thẻ QR đặt cọc','out','sent',$2,$3::jsonb,'Nhân viên') returning *`,[conversation.id,sent.externalMessageId??null,JSON.stringify([imageAttachment])])).rows[0];broadcast('message.created',image);}}}
  const sentAt=(await query<any>("update public.payments set deposit_sent_at=now(),deposit_sending_at=null where id=$1 returning deposit_sent_at",[deposit.deposit_id])).rows[0].deposit_sent_at;broadcast('deposit.sent',{conversation_id:conversation.id,deposit_id:deposit.deposit_id,sent_at:sentAt,image_url:deposit.image_url||null});return {message,sent_at:sentAt,action:conversation.channel==='web'?{type:'DISPLAY_PAYMENT',data:deposit}:undefined};
 }catch(error){await query('update public.payments set deposit_sending_at=null where id=$1 and deposit_sent_at is null',[deposit.deposit_id]);throw error;}
}

export async function advanceGuestJourney(conversation:any,property?:any){
 const profile=await getProfile(conversation.id);if(!profile||missingProfile(profile).length)return {ready:false};
 const reservation=(await query<any>('select * from public.reservations where conversation_id=$1 order by created_at desc limit 1',[conversation.id])).rows[0];if(!reservation)return {ready:false};
 property=property||(await query<any>('select * from public.properties where id=$1',[conversation.property_id])).rows[0];
 const agreement=(await query<any>('select * from public.agreements where conversation_id=$1 order by created_at desc limit 1',[conversation.id])).rows[0];
 // Agreement creation/sending is intentionally staff-controlled in /agreement and /agreement/send.
 return {ready:true,agreement_id:agreement?.id||null};
}
export async function sendStaffAttachment(conversation:any,media:any,caption:string){
 await query("update public.conversations set mode='ai' where id=$1 and mode='human'",[conversation.id]);
 const account=conversation.channel_account_id?(await query<any>("select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status='active'",[conversation.channel_account_id])).rows[0]:undefined;
 const type=media.mime.startsWith('image/')?'image':media.mime.startsWith('audio/')?'audio':'file',attachment={type,url:media.url,name:media.name,mime:media.mime,size:media.size};let deliveryStatus:'sent'|'failed'='sent',externalId:string|null=null,error:string|null=null;
 if(conversation.channel!=='web'){
  const base=process.env.PUBLIC_BASE_URL||'http://localhost:3000',url=base+media.url,adapter=adapters[conversation.channel as ChannelName] as any;
  if(account?.access_token&&!process.env.PUBLIC_BASE_URL){deliveryStatus='failed';error='PUBLIC_BASE_URL is required to send channel attachments';}
  else if(typeof adapter?.sendAttachment==='function'){const result=await adapter.sendAttachment({...conversation,channel_account:account},{...attachment,url,caption});deliveryStatus=result.status;externalId=result.externalMessageId||null;error=result.error||null;if(deliveryStatus==='failed'){const fallback=await adapter.send({...conversation,channel_account:account},[caption,url].filter(Boolean).join(' '));if(fallback.status==='sent'){deliveryStatus='sent';externalId=fallback.externalMessageId||null;error=null;}}}
  else{const result=await adapter.send({...conversation,channel_account:account},[caption,url].filter(Boolean).join(' '));deliveryStatus=result.status;externalId=result.externalMessageId||null;error=result.error||null;}
 }
 const saved=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,external_message_id,error,attachments,sender_name) values($1,'staff',$2,'out',$3,$4,$5,$6::jsonb,'Nhân viên') returning id,conversation_id,role,content,direction,delivery_status,external_message_id,error,attachments,sender_name,created_at`,[conversation.id,caption,deliveryStatus,externalId,error,JSON.stringify([attachment])])).rows[0];
 const updated=(await query<any>('update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at',[conversation.id,(caption||(type==='audio'?'🎤 Tin nhắn thoại':media.name)).slice(0,500)])).rows[0];broadcast('message.created',saved);broadcast('conversation.updated',updated);return saved;
}

export async function sendOutbound(conversation:any,text:string,role:'ai'|'staff',replyToMessageId:number|null){
 const queued=await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name,reply_to_message_id)
  values($1,$2,$3,'out','queued','[]'::jsonb,$4,$5) returning id,conversation_id,role,content,direction,external_message_id,delivery_status,attachments,sender_name,reply_to_message_id,created_at`,[conversation.id,role,text,role==='staff'?'Nhân viên':null,replyToMessageId]);
 const account=conversation.channel_account_id?(await query<any>('select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status=\'active\'',[conversation.channel_account_id])).rows[0] as ChannelAccount|undefined:undefined;
 const adapter=adapters[conversation.channel as ChannelName];
 const result=await adapter.send({...conversation,channel_account:account},text);
 const saved=await query<any>(`update public.messages set external_message_id=$2,delivery_status=$3,error=$4 where id=$1 returning id,conversation_id,role,content,direction,external_message_id,delivery_status,error,attachments,sender_name,reply_to_message_id,created_at`,[queued.rows[0].id,result.externalMessageId??null,result.status,result.error??null]);
 const preview=String(text).slice(0,500);
 const updated=await query<any>(`update public.conversations set last_message_preview=$2,last_message_at=now(),needs_staff_at=case when $3 then null else needs_staff_at end,needs_staff_reason=case when $3 then null else needs_staff_reason end where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at,needs_staff_at,needs_staff_reason`,[conversation.id,preview,role==='staff'&&result.status!=='failed']); // nhân viên đã nhắn khách → tắt cờ "Cần nhân viên"
 broadcast('message.created',saved.rows[0]);broadcast('message.updated',saved.rows[0]);broadcast('conversation.updated',updated.rows[0]);
 if(role==='ai'){const lang=await guestLanguage(conversation.id);translateMessageInBackground(saved.rows[0],lang);}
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

// What the AI knows right now: the saved profile, completed with details the guest typed anywhere in the chat.
// Used only to decide which question to ask next — nothing is written until staff press "Tích hợp".
export async function knownProfile(conversationId:string){
 const saved:any=(await getProfile(conversationId))||{};
 const property=(await query<any>('select property_id from public.conversations where id=$1',[conversationId])).rows[0];
 const found:any=await chatFacts(conversationId,property?.property_id);
 const out:any={...saved};for(const k of ['full_name','phone','country','id_type'])if(!out[k]&&found[k])out[k]=found[k];
 if(out.country&&!out.id_type)out.id_type=out.country==='VN'?'cccd':'passport';
 return out;
}

// Đọc cả đoạn chat (khách + AI/nhân viên + kết quả tìm phòng) để lấy thông tin theo ngữ cảnh; có khoá OpenAI thì
// nhờ mô hình điền thêm những ô quy tắc chưa tìm ra (luôn kiểm tra lại giá trị trước khi dùng).
// Địa chỉ giao hàng khách tự nói: "địa chỉ: …", "giao tới …", "ship về …" (lấy câu gần nhất)
export function findAddress(history:any[]){
 let out:string|undefined;
 for(const t of history){if(t.role!=='guest')continue;const m=String(t.content||'').match(/(?:địa chỉ(?: (?:nhận|giao)(?: hàng)?)?|dia chi|giao (?:tới|đến|toi|den|về|ve|qua|giúp|giup)(?: (?:em|anh|chị|mình))?(?: (?:tới|đến|về))?|ship (?:tới|đến|về|qua|toi|den|ve))\s*(?:là|la|ở|o|tại|tai)?\s*[:：-]?\s*(.{6,160})/iu);if(m){const a=m[1].split(/\n/)[0].replace(/[.!?…]+\s*$/u,'').replace(/(?:[\s,]+(?:nhé|nhe|nha|ạ|à|với|em|giúp (?:em|mình|anh|chị)))+\s*$/iu,'').trim();if(/\d|đường|phường|quận|hẻm|ngõ|kiệt|thôn|xã|huyện|tp\.?|thành phố/iu.test(a))out=a;}}
 return out;
}
// "Tích hợp" (F&B): họ tên, SĐT, quốc gia, địa chỉ giao hàng — đọc theo quy tắc trước, thiếu thì hỏi AI (OpenAI-compatible hoặc Gemini).
async function chatFacts(conversationId:string,_propertyId?:string){
 const history=await loadHistory(conversationId);
 const base:any=extractFromChat(history,[],inferDates),facts:any={};
 for(const k of ['full_name','phone','country'])if(base[k])facts[k]=base[k];
 const address=findAddress(history);if(address)facts.address=address;
 const missing=['full_name','phone','country','address'].filter(k=>!facts[k]);
 if(missing.length&&(process.env.OPENAI_API_KEY||process.env.GEMINI_API_KEY))Object.assign(facts,await modelFacts(history,missing,facts));
 return facts;
}
async function modelFacts(history:any[],missing:string[],known:any){
 const transcript=history.filter(t=>t.role!=='tool').slice(-40).map(t=>`${t.role==='guest'?'Khách':'Quán'}: ${String(t.content).slice(0,500)}`).join('\n');
 const system=`Trích thông tin khách đặt món / đặt bàn từ đoạn chat của quán ăn. Chỉ trả JSON với các khoá: ${missing.join(', ')}. full_name: họ tên khách tự nói; phone; country: mã ISO 2 chữ; address: địa chỉ nhận hàng khách đưa. Không chắc chắn thì để null, không đoán. Đã biết: ${JSON.stringify(known)}.`;
 try{
  let text='';
  if(process.env.OPENAI_API_KEY){const r=await fetch((process.env.OPENAI_BASE_URL||'https://api.openai.com/v1')+'/chat/completions',{method:'POST',headers:{authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({model:process.env.SUMMARY_MODEL||'gpt-4o-mini',temperature:0,response_format:{type:'json_object'},messages:[{role:'system',content:system},{role:'user',content:transcript}]}),signal:AbortSignal.timeout(10_000)});if(!r.ok)return {};text=(await r.json() as any).choices?.[0]?.message?.content||'{}';}
  else{const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.LLM_MODEL||'gemini-3.5-flash-lite'}:generateContent?key=${process.env.GEMINI_API_KEY}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:transcript}]}],generationConfig:{temperature:0,responseMimeType:'application/json'}}),signal:AbortSignal.timeout(15_000)});if(!r.ok)return {};text=(await r.json() as any).candidates?.[0]?.content?.parts?.map((p:any)=>p.text||'').join('')||'{}';}
  const p=JSON.parse(text),out:any={};
  if(missing.includes('full_name')&&typeof p.full_name==='string'&&/^[\p{L}\s'.-]{2,60}$/u.test(p.full_name.trim()))out.full_name=p.full_name.trim();
  if(missing.includes('phone')&&p.phone){const ph=findPhone(String(p.phone));if(ph)out.phone=ph;}
  if(missing.includes('country')&&typeof p.country==='string'&&COUNTRY_CODES.includes(p.country.toUpperCase()))out.country=p.country.toUpperCase();
  if(missing.includes('address')&&typeof p.address==='string'&&p.address.trim().length>=6)out.address=p.address.trim().slice(0,300);
  return out;}catch{return {};}
}

// "Tích hợp": đọc lại cả đoạn chat, điền panel (không ghi đè phần nhân viên đã gõ) và làm mới tóm tắt.
export async function integrateConversation(conversationId:string,propertyId:string){
 await ensureProfile(conversationId,propertyId);
 await transcribePending(conversationId); // nghe tin nhắn thoại trước để AI điền được thông tin khách nói
 const found:any=await chatFacts(conversationId,propertyId);
 if(Object.keys(found).length)await mergeProfile(conversationId,propertyId,found,'ai');
 return refreshSummary(conversationId);
}
