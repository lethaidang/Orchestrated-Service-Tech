# Diff đầy đủ — Tính năng đa ngôn ngữ

So sánh với các bản sao UTF-8 lưu trước khi sửa trong `.backup-multilang/`. Bản diff dạng unified; file mới được so với rỗng.

```diff
===================================================================
--- a/src/services/profile.ts	
+++ b/src/services/profile.ts	
@@ -35,4 +35,9 @@
 export async function purgePrivateFiles(){const due=await query<any>('delete from public.private_files where delete_after<=now() returning id,storage_path');for(const f of due.rows){await fs.rm(f.storage_path,{force:true});await query('update public.guest_profiles set id_front_file_id=nullif(id_front_file_id,$1),id_back_file_id=nullif(id_back_file_id,$1) where id_front_file_id=$1 or id_back_file_id=$1',[f.id]);await query('update public.guest_companions set id_front_file_id=nullif(id_front_file_id,$1),id_back_file_id=nullif(id_back_file_id,$1) where id_front_file_id=$1 or id_back_file_id=$1',[f.id]);}}
 export const agreementToken=()=>randomBytes(32).toString('base64url');
 export function isClearlyEnglish(text:string){if(/[à-ỹđ]/i.test(text))return false;const words=String(text||'').toLowerCase().match(/\b(?:please|hello|hi|looking|booking|book|room|check|stay|nationality|passport|thanks|thank|could|would|available|reservation|deposit|guest|need|want|your|you|with|from|about|have|the)\b/g)||[];return new Set(words).size>=2;}
-export async function guestLanguage(conversationId:string){const rows=await query<any>("select content from public.messages where conversation_id=$1 and role='guest' order by created_at desc,id desc limit 8",[conversationId]);const transcript=rows.rows.map((r:any)=>String(r.content||'')).join(' ');return isClearlyEnglish(transcript)?'en':'vi';}
+export type GuestLanguage='vi'|'en'|'ko'|'zh'|'ja';
+export function detectGuestLanguage(text:string):GuestLanguage{
+ const s=String(text||'');if(/[\u3040-\u30ff]/.test(s))return 'ja';if(/[\uac00-\ud7af]/.test(s))return 'ko';if(/[\u3400-\u9fff]/.test(s))return 'zh';
+ return isClearlyEnglish(s)?'en':'vi';
+}
+export async function guestLanguage(conversationId:string):Promise<GuestLanguage>{const rows=await query<any>("select content from public.messages where conversation_id=$1 and role='guest' order by created_at desc,id desc limit 8",[conversationId]);const transcript=rows.rows.map((r:any)=>String(r.content||'')).join(' ');return detectGuestLanguage(transcript);}
===================================================================
--- a/src/services/reception.ts	
+++ b/src/services/reception.ts	
@@ -4,6 +4,7 @@
 // Trả lời bằng tiếng Việt, hoặc tiếng Anh nếu khách nhắn tiếng Anh; một tin có nhiều câu hỏi thì trả lời đủ.
 import {query} from '../db.js';
 import {getProfile} from './profile.js';
+import {detectGuestLanguage} from './profile.js';
 import {fold,MARK,matchRoom,extractFromChat,type Turn,type Room} from './extract.js';
 export {fold,MARK,matchRoom};
 const vnd=(n:any)=>`${Number(n).toLocaleString('vi-VN')}đ`;
@@ -35,13 +36,13 @@
 // ---------- Ngôn ngữ khách ----------
 const VI_WORDS=/\b(phong|gia|khong|cho|minh|ban|em|anh|chi|dat|ngay|nguoi|bao nhieu|duoc|nhe|nha|vay|oi|toi|muon|con|di|den|tu|co)\b/g;
 const EN_WORDS=/\b(hi|hello|hey|what|when|where|which|how|do|does|is|are|there|can|could|would|i|we|my|room|rooms|price|prices|check-?in|check-?out|airport|pickup|available|availability|book|booking|night|nights|people|guests|thanks|thank|please|wifi|breakfast|yes|sure|the|you|your|have)\b/g;
-export function langOf(text:string):'vi'|'en'|null{
- const t=String(text||'');if(/[à-ỹđ]/i.test(t))return 'vi';
+export function langOf(text:string):'vi'|'en'|'ko'|'zh'|'ja'|null{
+ const t=String(text||''),detected=detectGuestLanguage(t);if(detected!=='vi')return detected;if(/[à-ỹđ]/i.test(t))return 'vi';
  const en=(t.toLowerCase().match(EN_WORDS)||[]).length,vi=(fold(t).match(VI_WORDS)||[]).length;
  if(en>vi)return 'en';if(vi>en)return 'vi';return null;
 }
 // Tin ngắn không rõ tiếng (tên, SĐT, "ok") thì theo tiếng khách dùng gần nhất.
-function guestLang(message:string,history:Turn[]):'vi'|'en'{const own=langOf(message);if(own)return own;for(const h of [...history].reverse())if(h.role==='guest'){const l=langOf(h.content);if(l)return l;}return 'vi';}
+function guestLang(message:string,history:Turn[]):'vi'|'en'|'ko'|'zh'|'ja'{const own=langOf(message);if(own)return own;for(const h of [...history].reverse())if(h.role==='guest'){const l=langOf(h.content);if(l)return l;}return 'vi';}
 
 const AMENITIES:[RegExp,string,string][]=[
  [/dau xe|do xe|gui xe|bai xe|de xe|parking|park/,'chỗ đậu xe','parking'],[/wifi|wi-fi|internet/,'wifi','Wi-Fi'],[/an sang|breakfast|bua sang/,'bữa sáng','breakfast'],
@@ -119,7 +120,7 @@
  const q=fold(message),history=await loadHistory(ctx.conversation_id),aiTurns=history.filter(t=>t.role==='ai'||t.role==='staff');
  const lastAi=aiTurns.at(-1)?.content||'',seed=aiTurns.length;
  const rooms=ctx.property?.id?await roomTypes(ctx.property.id):[];
- const en=guestLang(message,history)==='en',L=(vi:string,e:string)=>en?e:vi;
+ const en=guestLang(message,history)!=='vi',L=(vi:string,e:string)=>en?e:vi;
  const reply=(content:string,action:any={type:'NONE'})=>({content,action});
 
  // Lời chào đứng đầu câu: chào lại, rồi trả lời phần còn lại (nếu có).
===================================================================
--- a/src/services/agent.ts	
+++ b/src/services/agent.ts	
@@ -1,7 +1,8 @@
 import {query} from '../db.js';
 import {checkAvailableRooms} from './availability.js';
 import {createHold} from './reservations.js';
-import {mergeProfile,guestLanguage} from './profile.js';
+import {mergeProfile,guestLanguage,detectGuestLanguage} from './profile.js';
+import {translateToLanguage} from './translation.js';
 import {receptionReply,recordOpenQuestion,ownerTopicOf} from './reception.js';
 
 const svcLine=(services:any[]=[])=>services.length?services.map(s=>`${s.name}: ${Number(s.price).toLocaleString('vi-VN')}đ${s.unit?'/'+s.unit:''}`).join('; '):'none';
@@ -17,6 +18,7 @@
  return out;
 }
 export const guestQuestions={vi:{full_name:'Dạ để em giữ phòng, anh/chị cho em xin họ và tên người nhận phòng ạ?',phone:'Anh/chị cho em xin số điện thoại để tiện liên hệ khi nhận phòng ạ.',country:'Anh/chị mang quốc tịch nào ạ? Em hỏi để chuẩn bị đúng giấy tờ khai báo tạm trú.',id_type:'Anh/chị sẽ dùng căn cước công dân hay hộ chiếu khi nhận phòng ạ?',consent:'Để làm thủ tục nhận phòng và khai báo tạm trú, anh/chị vui lòng gửi ảnh giấy tờ ạ; ảnh chỉ dùng cho thủ tục này và tự xoá sau 30 ngày. Anh/chị đồng ý chứ ạ?',cccd:'Anh/chị gửi giúp em ảnh mặt trước và mặt sau căn cước, chụp rõ nét, không lóa ạ.',passport:'Anh/chị gửi giúp em ảnh trang thông tin hộ chiếu (trang có ảnh), chụp rõ nét ạ.',agreement:'Em gửi anh/chị bản thỏa thuận lưu trú: {{agreement_link}} — anh/chị đọc và bấm "Đồng ý" giúp em ạ.',deposit:'Em gửi mã QR đặt cọc {{deposit_amount}} (nội dung: {{payment_description}}); phòng được giữ ngay khi bên em nhận cọc ạ.',fixed:'Dạ hiện bên em áp dụng giá cố định cho mọi đặt phòng, mong anh/chị thông cảm ạ.'},en:{full_name:'To hold the room, may I have the full name of the guest checking in?',phone:'Could you share a phone number we can reach you on for check-in?',country:'What is your nationality? This helps us prepare the residence registration.',id_type:'Will you check in with a national ID card or a passport?',consent:'For check-in and residence registration we need a photo of your ID; it is used only for this and deleted after 30 days. Do you agree?',cccd:'Please send clear photos of the front and back of your ID card.',passport:'Please send a clear photo of your passport’s information page (the one with your photo).',agreement:'Here is your stay agreement: {{agreement_link}} — please read it and press “Agree”.',deposit:'Here is the deposit QR for {{deposit_amount}} (reference: {{payment_description}}); your room is secured as soon as we receive it.',fixed:'Our prices are fixed for all bookings at the moment — thank you for understanding.'}};
+Object.assign(guestQuestions,{ko:{full_name:'예약을 위해 체크인하실 분의 성함을 알려주시겠어요?',phone:'체크인 안내를 위해 연락 가능한 전화번호를 알려주시겠어요?',country:'어느 나라 국적이신가요? 체류 등록 준비에 필요합니다.',id_type:'체크인 시 주민등록증과 여권 중 어떤 신분증을 사용하시나요?',consent:'체크인 및 체류 등록을 위해 신분증 사진이 필요합니다. 이 용도로만 사용하고 30일 후 삭제합니다. 동의하시나요?',cccd:'신분증 앞면과 뒷면을 선명하게 촬영해 보내 주세요.',passport:'사진이 있는 여권 정보 페이지를 선명하게 촬영해 보내 주세요.',agreement:'숙박 약관입니다: {{agreement_link}}. 읽어 보신 뒤 “동의”를 눌러 주세요.',deposit:'보증금 QR 코드입니다: {{deposit_amount}} (입금 메모: {{payment_description}}). 보증금이 확인되면 객실이 확정됩니다.',fixed:'모든 예약에 동일한 고정 요금이 적용됩니다. 양해해 주셔서 감사합니다.'},zh:{full_name:'为了为您保留房间，请告知入住人的姓名。',phone:'请提供一个方便入住时联系您的电话号码。',country:'请问您的国籍是什么？我们需要准备住宿登记。',id_type:'入住时您会使用身份证还是护照？',consent:'办理入住和住宿登记需要您的证件照片。照片仅用于此手续，并将在30天后删除。您同意吗？',cccd:'请发送身份证正反面清晰照片。',passport:'请发送护照资料页（带照片的一页）的清晰照片。',agreement:'这是住宿协议：{{agreement_link}}。请阅读后点击“同意”。',deposit:'这是押金二维码：{{deposit_amount}}（备注：{{payment_description}}）。收到押金后将为您保留房间。',fixed:'目前所有预订均采用固定价格，感谢您的理解。'}});
 export const toolDefs=[
  {name:'update_guest_profile',description:'Merge guest details into the conversation profile.',input_schema:{type:'object',properties:{full_name:{type:'string'},phone:{type:'string'},country:{type:'string'},id_type:{type:'string',enum:['cccd','passport']}}}},
  {name:'check_available_rooms',description:'Kiểm tra hạng phòng còn trống và giá server tính cho kỳ nghỉ.',input_schema:{type:'object',properties:{check_in:{type:'string'},check_out:{type:'string'},adults:{type:'integer'},children:{type:'integer'}},required:['check_in','check_out','adults']}},
@@ -66,10 +68,12 @@
 }
 function date(d:Date){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
 export async function mockAgent(message:string,ctx:any){
- const normalized=message.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase();if(/giam gia|uu dai|khuyen mai|discount|promotion|\bdeal\b/.test(normalized)){const lang=ctx.conversation_id?await guestLanguage(ctx.conversation_id):'vi';return {content:lang==='en'?guestQuestions.en.fixed:guestQuestions.vi.fixed,action:{type:'NONE'}};}
+ const normalized=message.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase();if(/giam gia|uu dai|khuyen mai|discount|promotion|\bdeal\b/.test(normalized)||/할인/.test(message)){const lang=ctx.conversation_id?await guestLanguage(ctx.conversation_id):'vi';return {content:(guestQuestions as any)[lang]?.fixed||guestQuestions.en.fixed,action:{type:'NONE'}};}
  // Chỉ chuyển người khi khách thật sự muốn gặp người / khiếu nại (nhắc "lễ tân" trong câu hỏi thường thì AI vẫn trả lời).
  if(/(gặp|nói chuyện với|nói chuyện|gọi|cần|chuyển|cho gặp|kết nối)\s+(với\s+)?(nhân viên|lễ tân|người thật|quản lý|chủ nhà)|khiếu nại|(gap|noi chuyen voi|goi|can|chuyen) (nhan vien|le tan|nguoi that|quan ly)|khieu nai|talk to (a |the )?(human|person|staff|someone|manager)|real person|speak to (a |the )?(human|person|staff|someone|manager)|complain/i.test(message)){await executeTool('handoff_to_human',{reason:'guest_requested',summary:message},ctx);const en=!/[à-ỹđ]/i.test(message)&&/\b(talk|speak|human|person|staff|complain|manager|someone)\b/i.test(message);return {content:en?"I've let our receptionist know 🙏 Please hold on a moment — they'll message you directly.":'Dạ em đã báo lễ tân rồi ạ 🙏 Anh/chị chờ em một chút, lễ tân sẽ nhắn trực tiếp cho mình ngay nhé.',action:{type:'HANDOFF'},handled:true};}
- const r=await receptionReply(message,ctx);return {...r,handled:true};
+ const r=await receptionReply(message,ctx),lang=ctx.conversation_id?await guestLanguage(ctx.conversation_id):detectGuestLanguage(message);
+ if(['ko','zh','ja'].includes(lang)&&(process.env.ANTHROPIC_API_KEY||process.env.OPENAI_API_KEY||process.env.GEMINI_API_KEY)){try{r.content=await translateToLanguage(r.content,lang)||r.content;}catch{}}
+ return {...r,handled:true};
 }
 export async function providerAgent(message:string,ctx:any){
  const defs=toolDefs.map(({name,description,input_schema})=>({name,description,parameters:input_schema}));
@@ -77,7 +81,8 @@
  // Câu chủ nhà đã trả lời: cùng chủ đề, hoặc có từ khoá (≥4 ký tự) trùng với câu khách.
  const words=(message.match(/[\p{L}\p{N}]{4,}/gu)||[]).slice(0,5).map((w:string)=>'%'+w+'%');
  const kb=(await query<any>('select content from public.kb_chunks where property_id=$1 and (source=$2 or content ilike any($3::text[])) order by id desc limit 5',[ctx.property.id,'owner_answer:'+ownerTopicOf(message),words])).rows;
- const prompt=systemPrompt(ctx.property)+(kb.length?'\nOwner-provided answers (use only when relevant; do not infer beyond them):\n'+kb.map((x:any)=>x.content).join('\n'):'')+(examples.length?'\nReceptionist corrections from this property:\n'+examples.map((x:any)=>`Khách hỏi: ${x.guest_text}\nAI định trả lời: ${x.ai_draft}\nLễ tân sửa thành: ${x.staff_text}`).join('\n\n'):'');
+ const language=ctx.conversation_id?await guestLanguage(ctx.conversation_id):'vi';
+ const prompt=systemPrompt(ctx.property)+`\nReply in the guest's language (${language}); preserve all property rules and use only verified facts.`+(kb.length?'\nOwner-provided answers (use only when relevant; do not infer beyond them):\n'+kb.map((x:any)=>x.content).join('\n'):'')+(examples.length?'\nReceptionist corrections from this property:\n'+examples.map((x:any)=>`Khách hỏi: ${x.guest_text}\nAI định trả lời: ${x.ai_draft}\nLễ tân sửa thành: ${x.staff_text}`).join('\n\n'):'');
  if(process.env.ANTHROPIC_API_KEY){const {default:Anthropic}=await import('@anthropic-ai/sdk');const client=new Anthropic({apiKey:process.env.ANTHROPIC_API_KEY});let msgs:any[]=await chatHistory(ctx,message);for(let i=0;i<5;i++){const r=await client.messages.create({model:process.env.LLM_MODEL||'claude-haiku-5-5',max_tokens:900,system:prompt,messages:msgs,tools:toolDefs as any});const blocks=r.content as any[];const calls=blocks.filter((x:any)=>x.type==='tool_use');if(!calls.length)return {content:blocks.filter((x:any)=>x.type==='text').map((x:any)=>x.text).join(''),action:ctx.actionFromTools};msgs=[...msgs,{role:'assistant',content:blocks}];const results=[];for(const c of calls){const result=await executeTool(c.name,c.input,ctx);ctx.actionFromTools=actionFor(c.name,result);results.push({type:'tool_result',tool_use_id:c.id,content:JSON.stringify(result)});}msgs=[...msgs,{role:'user',content:results}];}throw new Error('Agent reached tool call limit');}
  if(process.env.OPENAI_API_KEY){const {default:OpenAI}=await import('openai');const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY});let msgs:any[]=[{role:'system',content:prompt},...await chatHistory(ctx,message)];for(let i=0;i<5;i++){const r=await client.chat.completions.create({model:process.env.LLM_MODEL||'gpt-4o-mini',messages:msgs,tools:defs.map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:t.parameters}})) as any});const m=r.choices[0].message;const calls=(m.tool_calls||[]) as any[];if(!calls.length)return {content:m.content||'',action:ctx.actionFromTools};msgs.push(m as any);for(const call of calls){const result=await executeTool(call.function.name,JSON.parse(call.function.arguments),ctx);ctx.actionFromTools=actionFor(call.function.name,result);msgs.push({role:'tool',tool_call_id:call.id,content:JSON.stringify(result)});}}throw new Error('Agent reached tool call limit');}
  if(process.env.GEMINI_API_KEY){const {GoogleGenAI}=await import('@google/genai');const client=new GoogleGenAI({apiKey:process.env.GEMINI_API_KEY});let contents:any[]=(await chatHistory(ctx,message)).map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]}));for(let i=0;i<5;i++){const r=await client.models.generateContent({model:process.env.LLM_MODEL||'gemini-2.5-flash',contents,config:{systemInstruction:prompt,tools:[{functionDeclarations:defs as any}]}});const calls=r.functionCalls||[];if(!calls.length)return {content:r.text||'',action:ctx.actionFromTools};const parts=[];for(const call of calls){const result=await executeTool(call.name||'',call.args||{},ctx);ctx.actionFromTools=actionFor(call.name||'',result);parts.push({functionResponse:{name:call.name,response:{result}}});}contents=[...contents,{role:'model',parts:r.candidates?.[0]?.content?.parts||[]},{role:'user',parts}];}throw new Error('Agent reached tool call limit');}
===================================================================
--- a/src/services/translation.ts	
+++ b/src/services/translation.ts	
@@ -0,0 +1,16 @@
+import {query} from '../db.js';
+import {broadcast} from '../channels/events.js';
+
+export async function translateToLanguage(text:string,language:string):Promise<string|null>{
+ const target=language==='vi'?'Vietnamese':language==='ko'?'Korean':language==='zh'?'Chinese':language==='ja'?'Japanese':'English';
+ const prompt=`Translate this guest-facing message into natural ${target}. Keep names, numbers, links and placeholders unchanged. Return only the translation:\n\n${text}`;
+ if(process.env.ANTHROPIC_API_KEY){const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:process.env.LLM_MODEL||'claude-haiku-5-5',max_tokens:900,messages:[{role:'user',content:prompt}]})});if(!r.ok)throw new Error('Translation provider failed');const d:any=await r.json();return d.content?.find((x:any)=>x.type==='text')?.text?.trim()||null;}
+ if(process.env.OPENAI_API_KEY){const r=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${process.env.OPENAI_API_KEY}`},body:JSON.stringify({model:process.env.LLM_MODEL||'gpt-4o-mini',messages:[{role:'user',content:prompt}]})});if(!r.ok)throw new Error('Translation provider failed');const d:any=await r.json();return d.choices?.[0]?.message?.content?.trim()||null;}
+ if(process.env.GEMINI_API_KEY){const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.LLM_MODEL||'gemini-2.5-flash'}:generateContent?key=${process.env.GEMINI_API_KEY}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt}]}]})});if(!r.ok)throw new Error('Translation provider failed');const d:any=await r.json();return d.candidates?.[0]?.content?.parts?.[0]?.text?.trim()||null;}
+ return null;
+}
+export const translateToVietnamese=(text:string)=>translateToLanguage(text,'vi');
+export function translateMessageInBackground(message:any,language:string,translate=translateToVietnamese):Promise<void>{
+ if(language==='vi'||!(process.env.ANTHROPIC_API_KEY||process.env.OPENAI_API_KEY||process.env.GEMINI_API_KEY))return Promise.resolve();
+ return translate(String(message.content||'')).then(async translation=>{if(!translation)return;const saved=await query<any>('update public.messages set translation_vi=$2 where id=$1 returning *',[message.id,translation]);if(saved.rows[0])broadcast('message.updated',saved.rows[0]);}).catch(error=>{console.error('Message translation failed',error);});
+}
===================================================================
--- a/src/channels/pipeline.ts	
+++ b/src/channels/pipeline.ts	
@@ -16,6 +16,8 @@
 import {loadHistory,roomTypes} from '../services/reception.js';
 import {inferDates} from '../services/agent.js';
 import {findPhone} from '../services/profile.js';
+import {detectGuestLanguage} from '../services/profile.js';
+import {translateMessageInBackground} from '../services/translation.js';
 import type {ChannelAccount,ChannelAdapter,ChannelName,NormalizedInbound} from './types.js';
 
 const adapters:Record<ChannelName,ChannelAdapter>={messenger:new MetaAdapter('messenger'),instagram:new MetaAdapter('instagram'),zalo:new ZaloAdapter(),web:new WebAdapter(),telegram:new WebAdapter('telegram')};
@@ -37,6 +39,7 @@
  });
  if(conversation.duplicate)return {...conversation,aiReply:null,action:{type:'NONE'}};
  broadcast('message.created',conversation.message);broadcast('conversation.updated',conversation.conversation);
+ translateMessageInBackground(conversation.message,detectGuestLanguage(event.text));
  if(!['ai','review'].includes(conversation.conversation.mode)||(!event.text.trim()&&!(event.attachments||[]).length))return {...conversation,aiReply:null,action:{type:'NONE'}};
  // Lễ tân vừa nhắn khách → AI tạm dừng; lễ tân thôi nhắn STAFF_PAUSE_MINUTES phút thì AI tự trả lời lại.
  if((await query<any>(`select 1 from public.messages where conversation_id=$1 and role='staff' and created_at>now()-interval '${STAFF_PAUSE_MINUTES} minutes' limit 1`,[conversation.conversation.id])).rows[0])return {...conversation,aiReply:null,action:{type:'NONE'}};
@@ -54,7 +57,7 @@
   const action=result.action||context.actionFromTools||{type:'NONE'};
   let replyText=result.content;const profile=await knownProfile(conversation.conversation.id);// Câu trả lời đã tự dẫn dắt bước tiếp theo (lễ tân dự phòng) thì không gắn thêm câu xin thông tin; với AI thật,
   // chỉ nhắc thông tin còn thiếu khi đã có đặt phòng — không xin họ tên lúc khách mới hỏi thông tin.
-  const intent=imageConsentMissing||(!(result as any).handled&&Boolean((await query<any>('select 1 from public.reservations where conversation_id=$1 limit 1',[conversation.conversation.id])).rows[0]));if(intent){const missing=missingProfile(profile);const lang=await guestLanguage(conversation.conversation.id);const questions:any={full_name:guestQuestions[lang].full_name,phone:guestQuestions[lang].phone,country:guestQuestions[lang].country,id_type:guestQuestions[lang].id_type,id_photos:!profile?.id_consent_at?guestQuestions[lang].consent:guestQuestions[lang][profile?.id_type==='passport'?'passport':'cccd']};if(imageConsentMissing)replyText=(replyText+'\n\n'+questions.id_photos).trim();else if(missing.length)replyText=(replyText+'\n\n'+questions[missing[0]]).trim();}
+  const intent=imageConsentMissing||(!(result as any).handled&&Boolean((await query<any>('select 1 from public.reservations where conversation_id=$1 limit 1',[conversation.conversation.id])).rows[0]));if(intent){const missing=missingProfile(profile);const lang=await guestLanguage(conversation.conversation.id),q=(guestQuestions as any)[lang]||guestQuestions.en;const questions:any={full_name:q.full_name,phone:q.phone,country:q.country,id_type:q.id_type,id_photos:!profile?.id_consent_at?q.consent:q[profile?.id_type==='passport'?'passport':'cccd']};if(imageConsentMissing)replyText=(replyText+'\n\n'+questions.id_photos).trim();else if(missing.length)replyText=(replyText+'\n\n'+questions[missing[0]]).trim();}
   await advanceGuestJourney(conversation.conversation,property);
   const outbound=await sendOutbound(conversation.conversation,replyText,'ai',null);
   // Mode "Duyệt": câu trả lời chỉ là nháp cho lễ tân, không trả về cho khách (widget web dùng aiReply/action).
@@ -65,7 +68,7 @@
 
 export async function deliverDeposit(conversation:any,deposit:any,role:'ai'|'staff'='staff'){
  const claimed=await query<any>("update public.payments set deposit_sending_at=now() where id=$1 and (deposit_sending_at is null or deposit_sending_at<now()-interval '1 minute') returning id",[deposit.deposit_id]);if(!claimed.rows[0])throw Object.assign(new Error('Deposit already sent or sending'),{statusCode:409});
- try{const lang=await guestLanguage(conversation.id),text=(lang==='en'?guestQuestions.en.deposit:guestQuestions.vi.deposit).replace('{{deposit_amount}}',Number(deposit.amount).toLocaleString('vi-VN')+(lang==='en'?' VND':' VND')).replace('{{payment_description}}',deposit.description);let message:any;const imageMeta=deposit.image_url?await findMedia(String(deposit.image_url).split('/').at(-1)||''):null;const imageAttachment=imageMeta?{type:'image',url:deposit.image_url,name:imageMeta.original_filename,mime:imageMeta.mime,size:Number(imageMeta.byte_size)}:null;
+ try{const lang=await guestLanguage(conversation.id),text=(((guestQuestions as any)[lang]||guestQuestions.en).deposit).replace('{{deposit_amount}}',Number(deposit.amount).toLocaleString('vi-VN')+' VND').replace('{{payment_description}}',deposit.description);let message:any;const imageMeta=deposit.image_url?await findMedia(String(deposit.image_url).split('/').at(-1)||''):null;const imageAttachment=imageMeta?{type:'image',url:deposit.image_url,name:imageMeta.original_filename,mime:imageMeta.mime,size:Number(imageMeta.byte_size)}:null;
   if(conversation.channel==='web'){const paymentAttachments=[{type:'payment',action:'DISPLAY_PAYMENT',qr_data_url:deposit.qr_data_url,checkout_url:deposit.checkout_url||null,image_url:deposit.image_url||null,amount:deposit.amount,description:deposit.description,bank:deposit.bank}];const saved=await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name) values($1,$2,$3,'out','sent',$4::jsonb,$5) returning id,conversation_id,role,content,direction,delivery_status,attachments,sender_name,created_at`,[conversation.id,'staff',text,JSON.stringify(paymentAttachments),'Lễ tân']);message=saved.rows[0];await query("update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1",[conversation.id,text.slice(0,500)]);broadcast('message.created',message);if(imageAttachment){const image=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name) values($1,'staff','Thẻ QR đặt cọc','out','sent',$2::jsonb,'Lễ tân') returning *`,[conversation.id,JSON.stringify([imageAttachment])])).rows[0];broadcast('message.created',image);}}
   else{const fullText=text+' '+(deposit.bank?.name||'')+' '+(deposit.bank?.account||'')+' '+(deposit.bank?.holder||'')+(deposit.checkout_url?' '+deposit.checkout_url:'');message=await sendOutbound(conversation,fullText,'staff',null);if(message.delivery_status==='failed')throw Object.assign(new Error(message.error||'Could not send deposit'),{statusCode:502});if(imageAttachment){const account=conversation.channel_account_id?(await query<any>("select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status='active'",[conversation.channel_account_id])).rows[0]:undefined;const adapter=adapters[conversation.channel as ChannelName] as any;const base=process.env.PUBLIC_BASE_URL||'http://localhost:3000',absolute=imageAttachment.url.startsWith('http')?imageAttachment.url:base+imageAttachment.url;let sent:any={status:'failed',error:'Adapter cannot send files'};if(typeof adapter?.sendAttachment==='function')sent=await adapter.sendAttachment({...conversation,channel_account:account},{url:absolute,name:imageAttachment.name,mime:imageAttachment.mime});else if(typeof adapter?.sendImage==='function'&&imageAttachment.mime.startsWith('image/'))sent=await adapter.sendImage({...conversation,channel_account:account},absolute);if(sent.status==='sent'){const image=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,external_message_id,attachments,sender_name) values($1,'staff','Thẻ QR đặt cọc','out','sent',$2,$3::jsonb,'Lễ tân') returning *`,[conversation.id,sent.externalMessageId??null,JSON.stringify([imageAttachment])])).rows[0];broadcast('message.created',image);}}}
   const sentAt=(await query<any>("update public.payments set deposit_sent_at=now(),deposit_sending_at=null where id=$1 returning deposit_sent_at",[deposit.deposit_id])).rows[0].deposit_sent_at;broadcast('deposit.sent',{conversation_id:conversation.id,deposit_id:deposit.deposit_id,sent_at:sentAt,image_url:deposit.image_url||null});return {message,sent_at:sentAt,action:conversation.channel==='web'?{type:'DISPLAY_PAYMENT',data:deposit}:undefined};
@@ -77,7 +80,7 @@
  const reservation=(await query<any>('select * from public.reservations where conversation_id=$1 order by created_at desc limit 1',[conversation.id])).rows[0];if(!reservation)return {ready:false};
  property=property||(await query<any>('select * from public.properties where id=$1',[conversation.property_id])).rows[0];
  let agreement=(await query<any>('select * from public.agreements where conversation_id=$1 order by created_at desc limit 1',[conversation.id])).rows[0];
- if(!agreement){const room=(await query<any>('select rt.name from public.reservation_rooms rr join public.rooms rm on rm.id=rr.room_id join public.room_types rt on rt.id=rm.room_type_id where rr.reservation_id=$1 limit 1',[reservation.id])).rows[0];const pct=Number(property.deposit_pct||30),depositAmount=Math.ceil(Number(reservation.total)*pct/100/1000)*1000;const snapshot={...profile,property_name:property.name,property_address:property.address,booking_code:reservation.code,check_in:reservation.check_in,check_out:reservation.check_out,check_in_time:property.check_in_time,check_out_time:property.check_out_time,room_name:room?.name||'',nights:Math.round((Date.parse(reservation.check_out)-Date.parse(reservation.check_in))/86400000),adults:reservation.adults,children:reservation.children,total:reservation.total,deposit_pct:pct,deposit_amount:depositAmount,balance_amount:Number(reservation.total)-depositAmount,currency:property.currency};const token=agreementToken(),rendered=await legalAgreement(snapshot,token);if(rendered){agreement=(await query<any>("insert into public.agreements(property_id,conversation_id,reservation_id,token,status,snapshot,html,html_sha256) values($1,$2,$3,$4,'sent',$5,$6,$7) returning *",[property.id,conversation.id,reservation.id,token,JSON.stringify(snapshot),rendered.html,rendered.html_sha256])).rows[0];const link=`${process.env.PUBLIC_BASE_URL||'http://localhost:3000'}/a/${token}`;const lang=await guestLanguage(conversation.id);const msg=(lang==='en'?guestQuestions.en.agreement:guestQuestions.vi.agreement).replace('{{agreement_link}}',link);await sendOutbound(conversation,msg,'ai',null);broadcast('agreement.updated',{conversation_id:conversation.id,id:agreement.id,status:'sent',public_url:'/a/'+token,accepted_at:null});}}
+ if(!agreement){const room=(await query<any>('select rt.name from public.reservation_rooms rr join public.rooms rm on rm.id=rr.room_id join public.room_types rt on rt.id=rm.room_type_id where rr.reservation_id=$1 limit 1',[reservation.id])).rows[0];const pct=Number(property.deposit_pct||30),depositAmount=Math.ceil(Number(reservation.total)*pct/100/1000)*1000;const snapshot={...profile,property_name:property.name,property_address:property.address,booking_code:reservation.code,check_in:reservation.check_in,check_out:reservation.check_out,check_in_time:property.check_in_time,check_out_time:property.check_out_time,room_name:room?.name||'',nights:Math.round((Date.parse(reservation.check_out)-Date.parse(reservation.check_in))/86400000),adults:reservation.adults,children:reservation.children,total:reservation.total,deposit_pct:pct,deposit_amount:depositAmount,balance_amount:Number(reservation.total)-depositAmount,currency:property.currency};const token=agreementToken(),rendered=await legalAgreement(snapshot,token);if(rendered){agreement=(await query<any>("insert into public.agreements(property_id,conversation_id,reservation_id,token,status,snapshot,html,html_sha256) values($1,$2,$3,$4,'sent',$5,$6,$7) returning *",[property.id,conversation.id,reservation.id,token,JSON.stringify(snapshot),rendered.html,rendered.html_sha256])).rows[0];const link=`${process.env.PUBLIC_BASE_URL||'http://localhost:3000'}/a/${token}`;const lang=await guestLanguage(conversation.id);const msg=(((guestQuestions as any)[lang]||guestQuestions.en).agreement).replace('{{agreement_link}}',link);await sendOutbound(conversation,msg,'ai',null);broadcast('agreement.updated',{conversation_id:conversation.id,id:agreement.id,status:'sent',public_url:'/a/'+token,accepted_at:null});}}
  return {ready:true,agreement_id:agreement?.id||null};
 }
 export async function sendStaffAttachment(conversation:any,media:any,caption:string){
@@ -97,6 +100,7 @@
 export async function sendOutbound(conversation:any,text:string,role:'ai'|'staff',replyToMessageId:number|null){
  if(role==='ai'&&conversation.mode==='review') {
   const draft=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,reply_to_message_id) values($1,'ai',$2,'out','draft','[]'::jsonb,$3) returning id,conversation_id,role,content,direction,delivery_status,attachments,created_at`,[conversation.id,text,replyToMessageId])).rows[0];
+  const lang=await guestLanguage(conversation.id);translateMessageInBackground(draft,lang);
   const updated=await query<any>('update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at',[conversation.id,text.slice(0,500)]);
   broadcast('message.created',draft);broadcast('conversation.updated',updated.rows[0]);return draft;
  }
@@ -109,6 +113,7 @@
  const preview=String(text).slice(0,500);
  const updated=await query<any>(`update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at`,[conversation.id,preview]);
  broadcast('message.created',saved.rows[0]);broadcast('message.updated',saved.rows[0]);broadcast('conversation.updated',updated.rows[0]);
+ if(role==='ai'){const lang=await guestLanguage(conversation.id);translateMessageInBackground(saved.rows[0],lang);}
  return saved.rows[0];
 }
 
===================================================================
--- a/src/db.ts	
+++ b/src/db.ts	
@@ -12,13 +12,13 @@
 export async function initDb(options:{memory?:boolean}={}) {
   if (process.env.DATABASE_URL&&!options.memory) { pool = new pg.Pool({connectionString:process.env.DATABASE_URL}); }
   else {
-    if(options.memory)local=new PGlite({extensions:{vector,btree_gist,pgcrypto}});
-    else {await fs.mkdir(path.join(root,'.data','pglite'),{recursive:true});local = new PGlite(path.join(root,'.data','pglite'), {extensions:{vector, btree_gist, pgcrypto}});}
+    if(options.memory||process.env.PGLITE_MEMORY==='1')local=new PGlite({extensions:{vector,btree_gist,pgcrypto}});
+    else {const dataDir=process.env.PGLITE_DATA_DIR||path.join(root,'.data','pglite');await fs.mkdir(dataDir,{recursive:true});local = new PGlite(dataDir, {extensions:{vector, btree_gist, pgcrypto}});}
   }
   await query(`create schema if not exists auth; create table if not exists auth.users(id uuid primary key); create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;`);
   if (!pool) await query(`do $$ begin create role authenticated; exception when duplicate_object then null; end $$;`);
   await query('create table if not exists public.hostia_migrations(name text primary key, applied_at timestamptz not null default now())');
-  for (const name of ['0001_init.sql','0002_phase1.sql','0003_inbox.sql','0004_inbox_actions.sql','0005_integration.sql','0006_agreement_audit.sql','0007_deposit_send.sql','0008_conversation_summaries.sql','0009_deposit_send_repair.sql','0010_payment_card_images.sql','0011_media_files.sql','0012_profile_stay_dates.sql','0013_room_guests_companions.sql','0014_review_and_owner_questions.sql']) {
+  for (const name of ['0001_init.sql','0002_phase1.sql','0003_inbox.sql','0004_inbox_actions.sql','0005_integration.sql','0006_agreement_audit.sql','0007_deposit_send.sql','0008_conversation_summaries.sql','0009_deposit_send_repair.sql','0010_payment_card_images.sql','0011_media_files.sql','0012_profile_stay_dates.sql','0013_room_guests_companions.sql','0014_review_and_owner_questions.sql','0015_message_translation.sql']) {
     const exists=await query('select 1 from public.hostia_migrations where name=$1',[name]);
     if (!exists.rows.length) { await query(await fs.readFile(path.join(root,'supabase','migrations',name),'utf8')); await query('insert into public.hostia_migrations(name) values($1)',[name]); }
   }
===================================================================
--- a/src/routes/inbox.ts	
+++ b/src/routes/inbox.ts	
@@ -6,6 +6,7 @@
 import {getSummary,refreshSummary} from '../services/summary.js';
 import {getProfile,profilePayload,detectGuestLanguage} from '../services/profile.js';
 import {MEDIA_TYPES,storeMedia} from '../services/media.js';
+import {translateToLanguage} from '../services/translation.js';
 
 export async function registerInboxRoutes(app:FastifyInstance,property:any){
  const staffToken=process.env.STAFF_TOKEN||(process.env.NODE_ENV==='production'?'':'demo-staff');
@@ -49,6 +50,7 @@
   await query("update public.conversations set mode='ai' where id=$1 and mode='human'",[conversation.id]);conversation.mode=conversation.mode==='human'?'ai':conversation.mode;
   const sent=await sendOutbound(conversation,text,'staff',replyTo);return reply.code(sent.delivery_status==='failed'?502:201).send(sent);
  });
+ app.post('/api/v1/inbox/conversations/:id/translate',async(req:any,reply)=>{if(!guard(req,reply))return;const c=(await query<any>('select id from public.conversations where id=$1 and property_id=$2',[req.params.id,property.id])).rows[0];if(!c)return reply.code(404).send({error:'Conversation not found'});const text=String(req.body?.text||'').trim(),language=String(req.body?.language||'');if(!text||!['en','ko','zh','ja'].includes(language))return reply.code(400).send({error:'Invalid translation request'});try{return {translation:await translateToLanguage(text,language)};}catch(e:any){return reply.code(502).send({error:e.message});}});
  app.post('/api/v1/inbox/conversations/:id/mode',async(req:any,reply)=>{const mode=req.body?.mode;if(!['ai','review','human'].includes(mode))return reply.code(400).send({error:'Invalid mode'});return changeMode(req,reply,property,mode,guard);});
  app.post('/api/v1/inbox/conversations/:id/drafts/:draftId/send',async(req:any,reply)=>{
   if(!guard(req,reply))return;const text=String(req.body?.text||'').trim();if(!text)return reply.code(400).send({error:'text is required'});
===================================================================
--- a/supabase/migrations/0015_message_translation.sql	
+++ b/supabase/migrations/0015_message_translation.sql	
@@ -0,0 +1,1 @@
+alter table public.messages add column if not exists translation_vi text;
===================================================================
--- a/public/chatost.js	
+++ b/public/chatost.js	
@@ -150,6 +150,8 @@
   const form = el('form', 'co-compose');
   const input = el('textarea'); input.rows = 1; input.placeholder = 'Nhập tin nhắn trả lời khách…'; input.setAttribute('aria-label', 'Tin nhắn');
   const send = el('button', 'co-send', '➤'); send.type = 'submit'; send.setAttribute('aria-label', 'Gửi');
+  const translateBtn = el('button', 'co-translate', 'Dịch sang ngôn ngữ khách'); translateBtn.type = 'button';
+  const translationPreview = el('div', 'co-translation-preview'); translationPreview.hidden = true;
   // Suggested-reply chips (deals / promotions) removed at the owner's request; not needed yet.
   const smart = el('div'); // detached placeholder so loadSuggestions keeps working for lead score + insights
   // 📎 attach images / files — sent as original files (no recompression) so photos stay HD
@@ -159,7 +161,7 @@
   fileInput.accept = 'image/jpeg,image/png,image/webp,image/gif,application/pdf,.docx,.xlsx';
   const tray = el('div', 'co-tray'); tray.hidden = true; tray.setAttribute('aria-label', 'Tệp sẽ gửi');
   const pending = []; // { file, url }
-  form.append(attachBtn, fileInput, input, send);
+  form.append(attachBtn, fileInput, input, translateBtn, send, translationPreview);
   conv.append(head, res, msgs, down, tray, form);
   main.append(status, booking, conv);
   const info = buildInfoPanel();
@@ -302,7 +304,9 @@
     const c = current(); if (!c) return;
     headAvatarSlot.replaceChildren(avatar(c, 42));
     headName.textContent = displayName(c);
-    headSub.textContent = (CHANNELS[c.channel]?.label || c.channel) + ' · ' + ({ai:'AI đang trả lời',review:'AI soạn nháp — chờ lễ tân duyệt',human:'Lễ tân đang tiếp quản'}[c.mode] || 'AI đang trả lời');
+    const languageLabel = ({vi:'Tiếng Việt',en:'English',ko:'한국어',zh:'中文',ja:'日本語'})[c.guest_language] || 'Tiếng Việt';
+    headSub.textContent = (CHANNELS[c.channel]?.label || c.channel) + ' · ' + languageLabel + ' · ' + ({ai:'AI đang trả lời',review:'AI soạn nháp — chờ lễ tân duyệt',human:'Lễ tân đang tiếp quản'}[c.mode] || 'AI đang trả lời');
+    translateBtn.hidden = c.guest_language === 'vi'; translateBtn.textContent = 'Dịch sang ' + languageLabel;
     modeBtn.textContent = ({ai:'✦ AI · đổi chế độ',review:'✍ Duyệt · đổi chế độ',human:'👤 Lễ tân · đổi chế độ'}[c.mode] || 'Đổi chế độ');
     modeBtn.className = 'co-mode' + (c.mode === 'human' ? ' human' : '') + (c.mode === 'review' ? ' review' : '');
     if (c.reservation_code) {
@@ -352,6 +356,7 @@
     const id = state.selected, url = '/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/drafts/' + m.id;
     const card = el('section', 'co-draft');
     card.append(el('div', 'co-draft-head', '✍ AI soạn nháp — chờ lễ tân duyệt'));
+    if (m.translation_vi) card.append(el('small', 'co-translation', '🇻🇳 Bản dịch: ' + m.translation_vi));
     const edit = el('textarea'); edit.value = draftEdits.get(m.id) ?? (m.content || ''); edit.setAttribute('aria-label', 'Sửa bản nháp AI');
     edit.addEventListener('input', () => draftEdits.set(m.id, edit.value));
     const actions = el('div', 'co-draft-actions');
@@ -402,6 +407,7 @@
     // cards to real messages based on keywords; removed — no fabricated content and no discounts.)
     renderRichContent(b, m.content || '');
     renderAttachments(b, m);
+    if (m.translation_vi) b.append(el('small', 'co-translation', '🇻🇳 Bản dịch: ' + m.translation_vi));
     const meta = el('div', 'co-meta');
     meta.append(el('span', null, new Date(m.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })));
     if (role !== 'guest') {
@@ -482,6 +488,14 @@
     } catch (e) { status.hidden = false; status.textContent = 'Gửi không thành công: ' + e.message; }
     finally { send.disabled = false; }
   }
+  translateBtn.addEventListener('click', async () => {
+    const c = current(); if (!c || !input.value.trim()) return;
+    const lang = c.guest_language || 'vi'; if (lang === 'vi') return;
+    translateBtn.disabled = true;
+    try { const result = await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/translate', { method: 'POST', body: JSON.stringify({ text: input.value, language: lang }) }); if (result.translation) { input.value = result.translation; translationPreview.hidden = false; translationPreview.textContent = 'Bản dịch để xem và sửa trước khi gửi: ' + result.translation; } }
+    catch (e) { status.hidden = false; status.textContent = 'Dịch không thành công: ' + e.message; }
+    finally { translateBtn.disabled = false; }
+  });
   function upsertMessage(m) {
     const arr = state.messages.get(m.conversation_id);
     if (arr) {
===================================================================
--- a/public/chatost.css	
+++ b/public/chatost.css	
@@ -564,3 +564,7 @@
 .co-draft textarea { display: block; width: 100%; min-height: 84px; padding: 9px 11px; border: 1px solid #f3d9a4; border-radius: 10px; background: #fff; color: inherit; font: inherit; resize: vertical; }
 .co-draft textarea:focus { outline: 2px solid var(--co-gold); outline-offset: 1px; }
 .co-draft-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
+.co-translation { display: block; margin-top: 6px; color: #58706a; font-size: 12px; line-height: 1.45; }
+.co-translate { padding: 7px 10px; border: 1px solid var(--co-mint-line); border-radius: 10px; background: #fff; color: var(--co-brand-2); font-size: 12px; font-weight: 700; }
+.co-translate:disabled { opacity: .6; }
+.co-translation-preview { grid-column: 1 / -1; padding: 7px 10px; border-radius: 9px; background: #fff; color: var(--co-muted); font-size: 12px; }
===================================================================
--- a/tests/summary.test.ts	
+++ b/tests/summary.test.ts	
@@ -2,7 +2,9 @@
 import type {FastifyInstance} from 'fastify';
 import {buildApp} from '../src/server.js';
 import {closeDb,initDb,query} from '../src/db.js';
-import {guestLanguage,isClearlyEnglish} from '../src/services/profile.js';
+import {guestLanguage,isClearlyEnglish,detectGuestLanguage} from '../src/services/profile.js';
+import {translateMessageInBackground} from '../src/services/translation.js';
+import {mockAgent,guestQuestions} from '../src/services/agent.js';
 import {getSummary,refreshSummary} from '../src/services/summary.js';
 import {inboxEvents} from '../src/channels/events.js';
 
@@ -15,7 +17,22 @@
   expect(isClearlyEnglish('toi muon dat phong hom nay')).toBe(false);
   expect(isClearlyEnglish('yes')).toBe(false);
   expect(isClearlyEnglish('Hello, I am looking for a room')).toBe(true);
+  expect(detectGuestLanguage('안녕하세요')).toBe('ko');expect(detectGuestLanguage('你好')).toBe('zh');expect(detectGuestLanguage('こんにちは')).toBe('ja');expect(detectGuestLanguage('Hello, I need a room')).toBe('en');expect(detectGuestLanguage('Xin chào, tôi cần phòng')).toBe('vi');
  });
+ it('stores a translated message after save and skips translation without a key',async()=>{
+  const c=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",[property.id,'translate-'+crypto.randomUUID()])).rows[0];
+  const m=(await query<any>("insert into public.messages(conversation_id,role,content,direction) values($1,'guest','안녕하세요','in') returning *",[c.id])).rows[0];
+  const keys=['ANTHROPIC_API_KEY','OPENAI_API_KEY','GEMINI_API_KEY'],saved=keys.map(k=>process.env[k]);keys.forEach(k=>process.env[k]='mock-key');
+  try{await translateMessageInBackground(m,'ko',async()=> 'Xin chào, tôi có thể giúp gì?');expect((await query<any>('select translation_vi from public.messages where id=$1',[m.id])).rows[0].translation_vi).toBe('Xin chào, tôi có thể giúp gì?');}
+  finally{keys.forEach((k,i)=>saved[i]===undefined?delete process.env[k]:process.env[k]=saved[i]!);}
+  const prev=keys.map(k=>process.env[k]);keys.forEach(k=>delete process.env[k]);
+  try{await translateMessageInBackground(m,'ko',async()=>{throw new Error('must not run');});}finally{keys.forEach((k,i)=>prev[i]===undefined?delete process.env[k]:process.env[k]=prev[i]!);}
+ });
+ it('answers a Korean discount request with the fixed Korean policy',async()=>{
+  const c=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",[property.id,'ko-fixed-'+crypto.randomUUID()])).rows[0];
+  await query("insert into public.messages(conversation_id,role,content,direction) values($1,'guest','할인해 주세요','in')",[c.id]);
+  const answer=await mockAgent('할인해 주세요',{conversation_id:c.id});expect(answer.content).toBe((guestQuestions as any).ko.fixed);
+ });
  it('refreshes and serves a persisted summary with profile through analyze',async()=>{
   const c=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'messenger',$2) returning id",[property.id,'summary-'+crypto.randomUUID()])).rows[0];
   await query("insert into public.messages(conversation_id,role,content,direction) values($1,'guest','I am looking for a room for two people?','in')",[c.id]);
```
