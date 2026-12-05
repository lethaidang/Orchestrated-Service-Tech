import {randomUUID} from 'node:crypto';
import {query,transaction} from '../db.js';
import {providerAgent,mockAgent} from '../services/agent.js';
import {MetaAdapter} from './meta.js';
import {ZaloAdapter} from './zalo.js';
import {WebAdapter} from './web.js';
import {broadcast} from './events.js';
import {extractProfile,mergeProfile,getProfile,missingProfile,storeImage,profilePayload,ensureProfile,guestLanguage} from '../services/profile.js';
import {renderAgreement} from '../templates/agreement.js';
import {agreementToken} from '../services/profile.js';
import {legalAgreement} from '../templates/legal.js';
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
 // Sau khi gửi QR, khách vẫn được AI tiếp tục trả lời. Tin lễ tân thường khác vẫn tạm dừng AI ngắn hạn.
 const depositSent=(await query<any>("select 1 from public.reservations r join public.payments p on p.reservation_id=r.id where r.conversation_id=$1 and p.kind='deposit' and p.deposit_sent_at is not null limit 1",[conversation.conversation.id])).rows[0];
 if(!depositSent&&(await query<any>(`select 1 from public.messages where conversation_id=$1 and role='staff' and created_at>now()-interval '${STAFF_PAUSE_MINUTES} minutes' limit 1`,[conversation.conversation.id])).rows[0])return {...conversation,aiReply:null,action:{type:'NONE'}};
 await ensureProfile(conversation.conversation.id,event.propertyId);
 const extracted=extractProfile(event.text);const lastOut=(await query<any>("select content from public.messages where conversation_id=$1 and role in ('ai','staff') and delivery_status is distinct from 'draft' order by created_at desc,id desc limit 1",[conversation.conversation.id])).rows[0]?.content||'';
 // "đồng ý" chỉ tính là đồng ý gửi giấy tờ khi câu vừa hỏi đúng là câu xin phép giấy tờ (không phải đồng ý đặt xe/dịch vụ)
 if(/30 ngày|30 days/i.test(lastOut)&&/^(vâng|vang|đồng ý|dong y|được|duoc|ok|okay|yes|tôi đồng ý)/i.test(event.text.trim()))await query('update public.guest_profiles set id_consent_at=coalesce(id_consent_at,now()),updated_at=now() where conversation_id=$1',[conversation.conversation.id]);
 void extracted; // owner rule: details are written to the Tích Hợp panel only when staff press "Tích hợp" (POST /analyze)
 let imageConsentMissing=false;for(const att of event.attachments||[]){if(!att?.url)continue;/* chỉ ảnh mới có thể là giấy tờ; tin thoại / tệp khác không hỏi xin ảnh giấy tờ */if(!(att.type==='image'||/^image\//.test(String(att.mime||''))))continue;const prof=await getProfile(conversation.conversation.id);if(!prof?.id_consent_at){imageConsentMissing=true;continue;}const side=prof.id_front_file_id?(prof.id_type==='cccd'?'back':null):'front';if(!side)continue;try{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10_000);const response=await fetch(att.url,{signal:controller.signal});clearTimeout(timer);const mime=(response.headers.get('content-type')||'').split(';')[0].toLowerCase();const len=Number(response.headers.get('content-length')||0);if(!mime.startsWith('image/')||len>8*1024*1024)continue;const data=Buffer.from(await response.arrayBuffer());if(data.length>8*1024*1024)continue;const safeMime=['image/jpeg','image/png','image/webp'].includes(mime)?mime:'';if(safeMime)await storeImage({propertyId:event.propertyId,conversationId:conversation.conversation.id,kind:side==='front'?'id_front':'id_back',mime:safeMime,data,requireConsent:true});}catch{}}
 const property=(await query<any>('select * from public.properties where id=$1',[event.propertyId])).rows[0];
 try{
  property.services=(await query<any>('select name,price,unit from public.services where property_id=$1 and is_active',[property.id])).rows;
  const context:any={property,services:property.services,conversation_id:conversation.conversation.id,actionFromTools:null,createPaymentLink:async(id:string)=>{const {createPaymentLink}=await import('../services/payments.js');return createPaymentLink(property.id,id);}};
  const result=await (process.env.ANTHROPIC_API_KEY||process.env.OPENAI_API_KEY||process.env.GEMINI_API_KEY?providerAgent:mockAgent)(event.text,context);
  const action=result.action||context.actionFromTools||{type:'NONE'};
  let replyText=result.content;const profile=await knownProfile(conversation.conversation.id);// Câu trả lời đã tự dẫn dắt bước tiếp theo (lễ tân dự phòng) thì không gắn thêm câu xin thông tin; với AI thật,
  // chỉ nhắc thông tin còn thiếu khi đã có đặt phòng — không xin họ tên lúc khách mới hỏi thông tin.
  const intent=(!(result as any).handled&&Boolean((await query<any>('select 1 from public.reservations where conversation_id=$1 limit 1',[conversation.conversation.id])).rows[0]));if(intent&&!imageConsentMissing){const missing=missingProfile(profile).filter((field:string)=>field!=='id_type'&&field!=='id_photos'&&field!=='consent');const lang=await guestLanguage(conversation.conversation.id),q=(guestQuestions as any)[lang]||guestQuestions.en;const questions:any={full_name:q.full_name,phone:q.phone,country:q.country};if(missing.length)replyText=(replyText+'\n\n'+questions[missing[0]]).trim();}
  await advanceGuestJourney(conversation.conversation,property);
  if(!String(replyText||'').trim()){const fallback=await (await import('../services/reception.js')).receptionReply(event.text,{property,services:property.services,conversation_id:conversation.conversation.id});replyText=fallback.content||'Dạ em chưa nhận được câu hỏi rõ ràng. Anh/chị muốn kiểm tra phòng, xem giá hay đặt xe đón sân bay ạ?';}
  const outbound=await sendOutbound(conversation.conversation,replyText,'ai',null);
  return {...conversation,aiReply:outbound,action};
 }catch(error:any){console.error('Inbox AI reply failed',error);return {...conversation,aiReply:null,action:{type:'NONE'},error:error.message};}
}

export async function deliverDeposit(conversation:any,deposit:any,role:'ai'|'staff'='staff'){
 const claimed=await query<any>("update public.payments set deposit_sending_at=now() where id=$1 and (deposit_sending_at is null or deposit_sending_at<now()-interval '1 minute') returning id",[deposit.deposit_id]);if(!claimed.rows[0])throw Object.assign(new Error('Deposit already sent or sending'),{statusCode:409});
 try{const lang=await guestLanguage(conversation.id);const amount=Number(deposit.amount).toLocaleString('vi-VN')+' ₫';const guestName=String(deposit.guest_name||'').trim();let text;if(lang==='en'){text=`Hello${guestName?` ${guestName}`:''}, here is the deposit QR for ${amount}. Please include “${deposit.description}” in the transfer reference. The room is confirmed when the payment is received.`;}else if(lang==='ko'){text=`${guestName?guestName+'님, ':''}보증금 ${amount}에 대한 결제 QR을 보내드립니다. 이체 메모는 “${deposit.description}”로 입력해 주세요. 입금이 확인되면 예약이 확정됩니다.`;}else if(lang==='zh'){text=`${guestName?guestName+'，':''}这是您的押金二维码，金额 ${amount}。请在转账备注中填写“${deposit.description}”。收到付款后您的房间将被确认。`;}else{text=`Dạ${guestName?` ${guestName}`:' anh/chị'}, em gửi mã QR đặt cọc ${amount}.\n\nVui lòng quét QR và ghi đúng nội dung chuyển khoản: ${deposit.description}.\n\nSau khi ngân hàng xác nhận nhận tiền, lễ tân sẽ xác nhận giữ phòng và gửi thông tin đặt phòng tiếp theo cho anh/chị ạ.`;}let message:any;const imageMeta=deposit.image_url?await findMedia(String(deposit.image_url).split('/').at(-1)||''):null;const imageAttachment=imageMeta?{type:'image',url:deposit.image_url,name:imageMeta.original_filename,mime:imageMeta.mime,size:Number(imageMeta.byte_size)}:null;
  if(conversation.channel==='web'){const paymentAttachments=[{type:'payment',action:'DISPLAY_PAYMENT',qr_data_url:deposit.qr_data_url,checkout_url:deposit.checkout_url||null,image_url:deposit.image_url||null,amount:deposit.amount,description:deposit.description,bank:deposit.bank}];const saved=await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name) values($1,$2,$3,'out','sent',$4::jsonb,$5) returning id,conversation_id,role,content,direction,delivery_status,attachments,sender_name,created_at`,[conversation.id,'staff',text,JSON.stringify(paymentAttachments),'Lễ tân']);message=saved.rows[0];await query("update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1",[conversation.id,text.slice(0,500)]);broadcast('message.created',message);}
  else{const fullText=text+' '+(deposit.bank?.name||'')+' '+(deposit.bank?.account||'')+' '+(deposit.bank?.holder||'')+(deposit.checkout_url?' '+deposit.checkout_url:'');message=await sendOutbound(conversation,fullText,'staff',null);if(message.delivery_status==='failed')throw Object.assign(new Error(message.error||'Could not send deposit'),{statusCode:502});if(imageAttachment){const account=conversation.channel_account_id?(await query<any>("select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status='active'",[conversation.channel_account_id])).rows[0]:undefined;const adapter=adapters[conversation.channel as ChannelName] as any;const base=process.env.PUBLIC_BASE_URL||'http://localhost:3000',absolute=imageAttachment.url.startsWith('http')?imageAttachment.url:base+imageAttachment.url;let sent:any={status:'failed',error:'Adapter cannot send files'};if(typeof adapter?.sendAttachment==='function')sent=await adapter.sendAttachment({...conversation,channel_account:account},{url:absolute,name:imageAttachment.name,mime:imageAttachment.mime});else if(typeof adapter?.sendImage==='function'&&imageAttachment.mime.startsWith('image/'))sent=await adapter.sendImage({...conversation,channel_account:account},absolute);if(sent.status==='sent'){const image=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,external_message_id,attachments,sender_name) values($1,'staff','Thẻ QR đặt cọc','out','sent',$2,$3::jsonb,'Lễ tân') returning *`,[conversation.id,sent.externalMessageId??null,JSON.stringify([imageAttachment])])).rows[0];broadcast('message.created',image);}}}
  const sentAt=(await query<any>("update public.payments set deposit_sent_at=now(),deposit_sending_at=null where id=$1 returning deposit_sent_at",[deposit.deposit_id])).rows[0].deposit_sent_at;broadcast('deposit.sent',{conversation_id:conversation.id,deposit_id:deposit.deposit_id,sent_at:sentAt,image_url:deposit.image_url||null});return {message,sent_at:sentAt,action:conversation.channel==='web'?{type:'DISPLAY_PAYMENT',data:deposit}:undefined};
 }catch(error){await query('update public.payments set deposit_sending_at=null where id=$1 and deposit_sent_at is null',[deposit.deposit_id]);throw error;}
}

export async function advanceGuestJourney(conversation:any,property?:any){
 const profile=await getProfile(conversation.id);if(!profile||missingProfile(profile).length)return {ready:false};
 const reservation=(await query<any>('select * from public.reservations where conversation_id=$1 order by created_at desc limit 1',[conversation.id])).rows[0];if(!reservation)return {ready:false};
 property=property||(await query<any>('select * from public.properties where id=$1',[conversation.property_id])).rows[0];
 let agreement=(await query<any>('select * from public.agreements where conversation_id=$1 order by created_at desc limit 1',[conversation.id])).rows[0];
 if(!agreement){const room=(await query<any>('select rt.name from public.reservation_rooms rr join public.rooms rm on rm.id=rr.room_id join public.room_types rt on rt.id=rm.room_type_id where rr.reservation_id=$1 limit 1',[reservation.id])).rows[0];const pct=Number(property.deposit_pct||30),depositAmount=Math.ceil(Number(reservation.total)*pct/100/1000)*1000;const snapshot={...profile,property_name:property.name,property_address:property.address,booking_code:reservation.code,check_in:reservation.check_in,check_out:reservation.check_out,check_in_time:property.check_in_time,check_out_time:property.check_out_time,room_name:room?.name||'',nights:Math.round((Date.parse(reservation.check_out)-Date.parse(reservation.check_in))/86400000),adults:reservation.adults,children:reservation.children,total:reservation.total,deposit_pct:pct,deposit_amount:depositAmount,balance_amount:Number(reservation.total)-depositAmount,currency:property.currency};const token=agreementToken(),rendered=await legalAgreement(snapshot,token);if(rendered){agreement=(await query<any>("insert into public.agreements(property_id,conversation_id,reservation_id,token,status,snapshot,html,html_sha256) values($1,$2,$3,$4,'sent',$5,$6,$7) returning *",[property.id,conversation.id,reservation.id,token,JSON.stringify(snapshot),rendered.html,rendered.html_sha256])).rows[0];const link=`${process.env.PUBLIC_BASE_URL||'http://localhost:3000'}/a/${token}`;const lang=await guestLanguage(conversation.id);const msg=(((guestQuestions as any)[lang]||guestQuestions.en).agreement).replace('{{agreement_link}}',link);await sendOutbound(conversation,msg,'ai',null);broadcast('agreement.updated',{conversation_id:conversation.id,id:agreement.id,status:'sent',public_url:'/a/'+token,accepted_at:null});}}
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
 const saved=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,external_message_id,error,attachments,sender_name) values($1,'staff',$2,'out',$3,$4,$5,$6::jsonb,'Lễ tân') returning id,conversation_id,role,content,direction,delivery_status,external_message_id,error,attachments,sender_name,created_at`,[conversation.id,caption,deliveryStatus,externalId,error,JSON.stringify([attachment])])).rows[0];
 const updated=(await query<any>('update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at',[conversation.id,(caption||(type==='audio'?'🎤 Tin nhắn thoại':media.name)).slice(0,500)])).rows[0];broadcast('message.created',saved);broadcast('conversation.updated',updated);return saved;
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

// Đọc cả đoạn chat (khách + AI/lễ tân + kết quả tìm phòng) để lấy thông tin theo ngữ cảnh; có khoá OpenAI thì
// nhờ mô hình điền thêm những ô quy tắc chưa tìm ra (luôn kiểm tra lại giá trị trước khi dùng).
async function chatFacts(conversationId:string,propertyId?:string){
 const history=await loadHistory(conversationId),rooms=propertyId?await roomTypes(propertyId):[];
 const facts:any=extractFromChat(history,rooms,inferDates);
 const missing=['full_name','phone','country','check_in_date','check_out_date','adults','room_type_id'].filter(k=>!facts[k]);
 if(missing.length&&process.env.OPENAI_API_KEY)Object.assign(facts,await modelFacts(history,rooms,missing,facts));
 if(facts.country&&!facts.id_type)facts.id_type=facts.country==='VN'?'cccd':'passport';
 return facts;
}
async function modelFacts(history:any[],rooms:any[],missing:string[],known:any){
 const transcript=history.filter(t=>t.role!=='tool').slice(-40).map(t=>`${t.role==='guest'?'Khách':'Lễ tân'}: ${String(t.content).slice(0,500)}`).join('\n');
 const today=new Date().toISOString().slice(0,10);
 try{const r=await fetch((process.env.OPENAI_BASE_URL||'https://api.openai.com/v1')+'/chat/completions',{method:'POST',headers:{authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({model:process.env.SUMMARY_MODEL||'gpt-4o-mini',temperature:0,response_format:{type:'json_object'},messages:[{role:'system',content:`Trích thông tin người nhận phòng từ đoạn chat. Hôm nay ${today}. Chỉ trả JSON với các khoá: ${missing.join(', ')}. full_name: họ tên khách tự nói; phone; country: mã ISO 2 chữ; check_in_date/check_out_date: YYYY-MM-DD; adults: số người; room_type_id: một trong ${JSON.stringify(rooms.map(x=>({id:x.room_type_id,name:x.name})))} mà khách đã chọn. Không chắc chắn thì để null, không đoán. Đã biết: ${JSON.stringify(known)}.`},{role:'user',content:transcript}]}),signal:AbortSignal.timeout(10_000)});
  if(!r.ok)return {};const p=JSON.parse((await r.json() as any).choices?.[0]?.message?.content||'{}'),out:any={};
  if(missing.includes('full_name')&&typeof p.full_name==='string'&&/^[\p{L}\s'.-]{2,60}$/u.test(p.full_name.trim()))out.full_name=p.full_name.trim();
  if(missing.includes('phone')&&p.phone){const ph=findPhone(String(p.phone));if(ph)out.phone=ph;}
  if(missing.includes('country')&&typeof p.country==='string'&&COUNTRY_CODES.includes(p.country.toUpperCase()))out.country=p.country.toUpperCase();
  for(const k of ['check_in_date','check_out_date'])if(missing.includes(k)&&/^\d{4}-\d{2}-\d{2}$/.test(String(p[k]||''))&&String(p[k])>=today)out[k]=p[k];
  if(missing.includes('adults')&&Number.isInteger(p.adults)&&p.adults>=1&&p.adults<=20)out.adults=p.adults;
  if(missing.includes('room_type_id')&&rooms.some(x=>x.room_type_id===p.room_type_id))out.room_type_id=p.room_type_id;
  return out;}catch{return {};}
}

// "Tích hợp": read the whole chat now, fill the panel (never overwriting what staff typed) and rebuild the summary.
export async function integrateConversation(conversationId:string,propertyId:string){
 await ensureProfile(conversationId,propertyId);
 await transcribePending(conversationId); // nghe tin nhắn thoại trước để AI điền được thông tin khách nói
 const found:any=await chatFacts(conversationId,propertyId);
 const saved:any=await getProfile(conversationId);const filled=saved?.filled_by||{};
 // Không ghi ngày nếu sẽ mâu thuẫn với ngày lễ tân đã nhập tay.
 const ci=filled.check_in_date==='staff'?String(saved.check_in_date||'').slice(0,10):found.check_in_date,co=filled.check_out_date==='staff'?String(saved.check_out_date||'').slice(0,10):found.check_out_date;
 if(ci&&co&&co<=ci){delete found.check_in_date;delete found.check_out_date;}
 if(Object.keys(found).length)await mergeProfile(conversationId,propertyId,found,'ai');
 return refreshSummary(conversationId);
}
