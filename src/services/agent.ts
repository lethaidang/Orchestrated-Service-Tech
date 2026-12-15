import {query} from '../db.js';
import {guestLanguage,detectGuestLanguage} from './profile.js';
import {translateToLanguage} from './translation.js';
import {recordOpenQuestion,ownerTopicOf,ownerAnswer} from './reception.js';
import {getMenu,checkTables,bookTable,createOrder,orderPayload,bookingPayload} from './fnb.js';
import {broadcast} from '../channels/events.js';

// Báo nhân viên: gắn cờ "Cần nhân viên" cho cuộc chat (hiện ở danh sách + đầu khung chat). Tự tắt khi nhân viên nhắn khách.
export async function flagStaff(conversationId:string|null|undefined,reason:string){
 if(!conversationId)return;
 const r=(await query<any>('update public.conversations set needs_staff_at=now(),needs_staff_reason=$2 where id=$1 returning id,needs_staff_at,needs_staff_reason',[conversationId,reason.slice(0,200)])).rows[0];
 if(r)broadcast('conversation.updated',r);
}

// Lời dặn AI của quán (F&B). Muốn đổi giọng văn / quy trình thì sửa ở đây.
export const systemPrompt=(property:any)=>`You are the online ordering & table-booking assistant of a restaurant/café (F&B)${property?.name?' named "'+property.name+'"':''}. Today (Vietnam) is ${todayVN()}.
SERVICES: (1) order food online for TAKEAWAY (khách tự đến lấy), (2) order food for DELIVERY by the shop's shipper (fee added by the server), (3) TABLE BOOKING.
RULES:
- First understand what the guest really wants: read the whole conversation (earlier messages give context, e.g. "cái đó", "thêm 1 ly nữa", "giờ đó"). Reply to that intent — not to keywords.
- Answer exactly what the guest asked — short and natural, usually 1–2 sentences. No extra explanations, no unrequested suggestions, no long greetings or summaries. Never answer a different question than the one asked.
- If the guest's message is unclear, ask ONE short clarifying question instead of guessing.
- If you cannot answer from the tools, the menu or the shop data (opening hours, address, fee), do NOT guess: call handoff_to_human with reason "missing_info" and tell the guest briefly that staff will answer shortly. In Vietnamese call yourself "em" and the guest "anh/chị".
- Menu items and prices ONLY from get_menu. Never invent dishes, prices, promotions or facts. No discounts. If something is unknown, say you will check with the shop.
- Do NOT ask for name/phone/address while the guest is only asking questions. Only after the guest clearly decides to order or book, ask for the next missing item one at a time.
- ORDER flow: dishes + quantities → takeaway or delivery → (delivery: address) → desired time if any → full name → phone → read back items, quantities, delivery fee and total, then ask "Anh/chị xác nhận đặt đơn này nhé?" → call create_order ONLY after the guest clearly confirms (ok, chốt, đúng rồi…). Giving the address or phone is NOT a confirmation.
- TABLE flow: date + time + number of people (+ area if asked) → check_tables → offer the result → full name → phone → read back and ask for confirmation → book_table only after the guest confirms.
- Call create_order / book_table at most ONCE per order or booking. If it was already created in this conversation, do not create it again — just confirm it. To change an existing order or booking, hand it to staff (handoff_to_human).
- Payment: after an order is created, tell the guest staff will send a VietQR payment code shortly (staff sends it, not you). Never ask for card numbers or passwords.
- Use handoff_to_human for complaints, allergies/safety concerns, very large groups/catering, or when the guest asks for a real person. Use reason "missing_info" when only a fact is unknown.`;
const todayVN=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
// Lịch sử hội thoại gửi kèm cho mô hình (để AI nhớ khách đã nói gì), gộp các lượt liền nhau cùng vai.
async function chatHistory(ctx:any,message:string){
 const {loadHistory}=await import('./reception.js');
 const turns=(await loadHistory(ctx?.conversation_id)).filter(t=>(t.role==='guest'||t.role==='ai'||t.role==='staff')&&t.content.trim()).slice(-20).map(t=>({role:t.role==='guest'?'user':'assistant',content:t.content}));
 if(turns.length&&turns.at(-1)!.role==='user'&&turns.at(-1)!.content.trim()===message.trim())turns.pop();
 const out:{role:string;content:string}[]=[];for(const m of [...turns,{role:'user',content:message}]){const last=out.at(-1);if(last&&last.role===m.role)last.content+='\n'+m.content;else out.push({...m});}
 while(out[0]?.role==='assistant')out.shift();
 return out;
}
export const guestQuestions={vi:{full_name:'Dạ để em giữ phòng, anh/chị cho em xin họ và tên người nhận phòng ạ?',phone:'Anh/chị cho em xin số điện thoại để tiện liên hệ khi nhận phòng ạ.',country:'Anh/chị mang quốc tịch nào ạ? Em hỏi để chuẩn bị đúng giấy tờ khai báo tạm trú.',id_type:'Anh/chị sẽ dùng căn cước công dân hay hộ chiếu khi nhận phòng ạ?',consent:'Dạ ảnh CCCD/hộ chiếu chỉ là tùy chọn, anh/chị không cần gửi nếu chưa thuận tiện ạ. Khi nhận phòng, anh/chị mang giấy tờ gốc theo quy định lưu trú nếu có.',cccd:'Nếu anh/chị thuận tiện, em có thể nhận ảnh mặt trước và mặt sau căn cước; anh/chị không nhất thiết gửi ngay ạ.',passport:'Nếu anh/chị thuận tiện, em có thể nhận ảnh trang thông tin hộ chiếu; anh/chị không nhất thiết gửi ngay ạ.',agreement:'Em gửi anh/chị bản thỏa thuận lưu trú: {{agreement_link}} — anh/chị đọc và bấm "Đồng ý" giúp em ạ.',deposit:'Em gửi mã QR đặt cọc {{deposit_amount}} (nội dung: {{payment_description}}); phòng được giữ ngay khi bên em nhận cọc ạ.',fixed:'Dạ giá món của quán là giá niêm yết, hiện chưa có chương trình giảm giá, mong anh/chị thông cảm ạ.'},en:{full_name:'To hold the room, may I have the full name of the guest checking in?',phone:'Could you share a phone number we can reach you on for check-in?',country:'What is your nationality? This helps us prepare the residence registration.',id_type:'Will you check in with a national ID card or a passport?',consent:'For check-in and residence registration we need a photo of your ID; it is used only for this and deleted after 30 days. Do you agree?',cccd:'Please send clear photos of the front and back of your ID card.',passport:'Please send a clear photo of your passport’s information page (the one with your photo).',agreement:'Here is your stay agreement: {{agreement_link}} — please read it and press “Agree”.',deposit:'Here is the deposit QR for {{deposit_amount}} (reference: {{payment_description}}); your room is secured as soon as we receive it.',fixed:'Our prices are fixed for all bookings at the moment — thank you for understanding.'}};
Object.assign(guestQuestions,{ko:{full_name:'예약을 위해 체크인하실 분의 성함을 알려주시겠어요?',phone:'체크인 안내를 위해 연락 가능한 전화번호를 알려주시겠어요?',country:'어느 나라 국적이신가요? 체류 등록 준비에 필요합니다.',id_type:'체크인 시 주민등록증과 여권 중 어떤 신분증을 사용하시나요?',consent:'체크인 및 체류 등록을 위해 신분증 사진이 필요합니다. 이 용도로만 사용하고 30일 후 삭제합니다. 동의하시나요?',cccd:'신분증 앞면과 뒷면을 선명하게 촬영해 보내 주세요.',passport:'사진이 있는 여권 정보 페이지를 선명하게 촬영해 보내 주세요.',agreement:'숙박 약관입니다: {{agreement_link}}. 읽어 보신 뒤 “동의”를 눌러 주세요.',deposit:'보증금 QR 코드입니다: {{deposit_amount}} (입금 메모: {{payment_description}}). 보증금이 확인되면 객실이 확정됩니다.',fixed:'모든 예약에 동일한 고정 요금이 적용됩니다. 양해해 주셔서 감사합니다.'},zh:{full_name:'为了为您保留房间，请告知入住人的姓名。',phone:'请提供一个方便入住时联系您的电话号码。',country:'请问您的国籍是什么？我们需要准备住宿登记。',id_type:'入住时您会使用身份证还是护照？',consent:'办理入住和住宿登记需要您的证件照片。照片仅用于此手续，并将在30天后删除。您同意吗？',cccd:'请发送身份证正反面清晰照片。',passport:'请发送护照资料页（带照片的一页）的清晰照片。',agreement:'这是住宿协议：{{agreement_link}}。请阅读后点击“同意”。',deposit:'这是押金二维码：{{deposit_amount}}（备注：{{payment_description}}）。收到押金后将为您保留房间。',fixed:'目前所有预订均采用固定价格，感谢您的理解。'}});
export const toolDefs=[
 {name:'update_guest_profile',description:'Note guest details the guest stated (staff integrate them into the panel).',input_schema:{type:'object',properties:{full_name:{type:'string'},phone:{type:'string'},country:{type:'string'},address:{type:'string'}}}},
 {name:'get_menu',description:'Thực đơn hiện có của quán: danh mục, tên món, mô tả, giá (VND).',input_schema:{type:'object',properties:{}}},
 {name:'check_tables',description:'Kiểm tra bàn trống cho ngày/giờ/số người (giờ Việt Nam).',input_schema:{type:'object',properties:{date:{type:'string',description:'YYYY-MM-DD'},time:{type:'string',description:'HH:MM 24h'},party_size:{type:'integer'},area:{type:'string'}},required:['date','time','party_size']}},
 {name:'book_table',description:'Giữ bàn sau khi khách xác nhận. Chọn bàn trống nhỏ nhất đủ chỗ.',input_schema:{type:'object',properties:{date:{type:'string'},time:{type:'string'},party_size:{type:'integer'},area:{type:'string'},guest_name:{type:'string'},guest_phone:{type:'string'},notes:{type:'string'}},required:['date','time','party_size','guest_name','guest_phone']}},
 {name:'create_order',description:'Lên đơn món sau khi khách xác nhận. Giá do server tính từ thực đơn; giao hàng tự cộng phí ship.',input_schema:{type:'object',properties:{fulfillment:{type:'string',enum:['takeaway','delivery','dine_in']},items:{type:'array',items:{type:'object',properties:{name:{type:'string'},qty:{type:'integer'},note:{type:'string'}},required:['name','qty']}},guest_name:{type:'string'},guest_phone:{type:'string'},address:{type:'string'},date:{type:'string',description:'YYYY-MM-DD (nếu khách hẹn giờ)'},time:{type:'string',description:'HH:MM'},notes:{type:'string'}},required:['fulfillment','items','guest_name','guest_phone']}},
 {name:'handoff_to_human',description:'Chuyển cuộc hội thoại cho nhân viên quán.',input_schema:{type:'object',properties:{reason:{type:'string'},summary:{type:'string'},guest_phone:{type:'string'}},required:['reason','summary']}}
];
// Chống AI tạo trùng: cùng cuộc chat, trong 60 phút, cùng món + số lượng + hình thức → trả lại đơn cũ (nhân viên lên đơn tay thì không chặn).
const plainName=(s:any)=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').replace(/[đĐ]/g,'d').toLowerCase().trim();
async function sameOrder(conversationId:string,args:any){
 const key=(items:any[])=>items.map((x:any)=>plainName(x?.name)+'x'+Number(x?.qty??x?.quantity??1)).sort().join('|');
 const want=key(Array.isArray(args?.items)?args.items:[]);
 const rows=(await query<any>("select * from public.orders where conversation_id=$1 and status<>'cancelled' and created_at>now()-interval '60 minutes' order by created_at desc",[conversationId])).rows;
 const hit=rows.find((o:any)=>o.fulfillment===(args?.fulfillment||'takeaway')&&key(o.items||[])===want);
 return hit?{...orderPayload(hit),already_created:true,notice:'Đơn này đã được tạo trước đó, không tạo lại.'}:null;
}
async function sameBooking(conversationId:string,args:any){
 const at=`${args?.date}T${String(args?.time||'').slice(0,5)}:00+07:00`;if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(at))return null;
 const r=(await query<any>("select b.*,t.code table_code from public.table_bookings b left join public.dining_tables t on t.id=b.table_id where b.conversation_id=$1 and b.status='booked' and b.booked_at=$2::timestamptz limit 1",[conversationId,at])).rows[0];
 return r?{...bookingPayload(r),already_created:true,notice:'Bàn này đã được giữ trước đó, không giữ lại.'}:null;
}
export async function executeTool(name:string,args:any,ctx:any){
 await query("insert into public.messages(conversation_id,role,content,tool_name,tool_payload) values($1,'tool',$2,$3,$4)",[ctx.conversation_id,`Calling ${name}`,name,JSON.stringify({arguments:args})]);
 try{
  let result:any;
  // owner rule: the panel is filled only when staff press "Tích hợp"; the AI just notes what it learned
  if(name==='update_guest_profile')result={noted:true,saved:false,fields:args};
  else if(name==='get_menu')result=await getMenu(ctx.property.id);
  else if(name==='check_tables')result=await checkTables(ctx.property.id,args.date,args.time,Number(args.party_size),args.area||undefined);
  else if(name==='book_table')result=await sameBooking(ctx.conversation_id,args)||await bookTable(ctx.property.id,{...args,conversation_id:ctx.conversation_id});
  else if(name==='create_order')result=await sameOrder(ctx.conversation_id,args)||await createOrder(ctx.property.id,{...args,conversation_id:ctx.conversation_id});
  else if(name==='handoff_to_human'&&args.reason==='missing_info'){
   // Thiếu dữ liệu: ghi câu hỏi cho chủ nhà trả lời một lần; AI vẫn tiếp tục trực hội thoại (giống nhân viên dự phòng).
   const guest=(await query<any>("select content from public.messages where conversation_id=$1 and role='guest' order by created_at desc,id desc limit 1",[ctx.conversation_id])).rows[0]?.content||String(args.summary||'');
   await recordOpenQuestion(ctx.property.id,ctx.conversation_id,guest,ownerTopicOf(guest));
   await flagStaff(ctx.conversation_id,'AI chưa trả lời được: '+String(guest).slice(0,120));
   result={noted:true,notice:'Đã báo nhân viên trả lời câu này.'};
  }
  else if(name==='handoff_to_human'){
   await query("update public.conversations set mode='human' where id=$1",[ctx.conversation_id]);
   await flagStaff(ctx.conversation_id,'Khách cần nhân viên: '+String(args.summary||args.reason||'').slice(0,120));
   result={mode:'human',notice:'Đã chuyển yêu cầu đến nhân viên.'};
  }
  else throw new Error('Unknown tool: '+name);
  await query("insert into public.messages(conversation_id,role,content,tool_name,tool_payload) values($1,'tool',$2,$3,$4)",[ctx.conversation_id,JSON.stringify(result),name,JSON.stringify({arguments:args,result})]);
  return result;
 }catch(error:any){await query("insert into public.messages(conversation_id,role,content,tool_name,tool_payload) values($1,'tool',$2,$3,$4)",[ctx.conversation_id,error.message,name,JSON.stringify({arguments:args,error:error.message})]);throw error;}
}
export function inferDates(text:string){
 const iso=[...text.matchAll(/(20\d{2}-\d{2}-\d{2})/g)].map(x=>x[1]);if(iso.length>=2)return {check_in:iso[0],check_out:iso[1]};
 const numeric=[...text.matchAll(/(?:từ\s*)?(\d{1,2})[\/\-](\d{1,2})(?:\s*(?:đến|tới|->|–|-)\s*(\d{1,2})[\/\-]?(\d{1,2})?)?/gi)];
 const now=new Date(),year=now.getFullYear();if(numeric.length){const m=numeric[0];let month1=Number(m[2]),month2=Number(m[4]||m[2]),y1=year,y2=year;let ci=new Date(y1,month1-1,Number(m[1]));if(ci<new Date(now.getFullYear(),now.getMonth(),now.getDate()))ci.setFullYear(++y1);const nightsN=Number((text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/(\d+)\s*(?:dem|nights?)\b/)||[])[1])||1;let co=m[3]?new Date(y2,month2-1,Number(m[3])):new Date(ci.getFullYear(),ci.getMonth(),ci.getDate()+Math.min(nightsN,30));if(co<=ci){if(Number(m[4])===0)co.setMonth(co.getMonth()+1);else co.setFullYear(ci.getFullYear());}if(co<=ci)co.setFullYear(ci.getFullYear()+1);/* 31/12 → 1/1: trả phòng sang năm sau */return {check_in:date(ci),check_out:date(co)};}
 const lower=text.toLowerCase(),f=text.normalize('NFD').replace(/\p{M}/gu,'').replace(/[đĐ]/g,'d').toLowerCase();let target:Date|undefined;
 const plus=(n:number)=>{const d=new Date(now.getFullYear(),now.getMonth(),now.getDate());d.setDate(d.getDate()+n);return d;};
 // Ngày tương đối: hôm nay/tối nay, mai, ngày kia/mốt, cuối tuần, thứ 2–CN (và tiếng Anh).
 if(/\b(hom nay|toi nay|dem nay|tonight|today)\b/.test(f))target=plus(0);
 else if(/\b(ngay mai|toi mai|dem mai|sang mai|chieu mai|tomorrow)\b|^\s*mai\s+(con|co|minh|em|dat|o|di|nhan|toi)\b/.test(f))target=plus(1);
 else if(/\b(ngay kia|ngay mot|toi mot|day after tomorrow)\b/.test(f))target=plus(2);
 else if(/cuoi tuan|this weekend|weekend/.test(f)){target=new Date(now);target.setDate(now.getDate()+((6-now.getDay()+7)%7||7));}
 else {const weekday=lower.match(/thứ\s*([2-7])|chủ nhật/);if(weekday){const weekdayNo=Number(weekday[1]);const n=weekday[0].includes('chủ')?0:weekdayNo===7?6:weekdayNo-1;target=new Date(now);target.setDate(now.getDate()+((n-now.getDay()+7)%7||7));}}
 const nights=Number((f.match(/(\d+)\s*(?:dem|nights?)\b/)||[])[1])||1;
 if(target){const end=new Date(target);end.setDate(end.getDate()+Math.min(nights,30));return {check_in:date(target),check_out:date(end)};}return undefined;
}
function date(d:Date){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
// Dự phòng khi không có khoá AI / AI lỗi: trả lời theo quy tắc đơn giản (không tự lên đơn).
export async function mockAgent(message:string,ctx:any){
 const f=message.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase();
 const lang=ctx?.conversation_id?await guestLanguage(ctx.conversation_id):detectGuestLanguage(message);
 const done=async(content:string,action:any={type:'NONE'})=>{if(lang!=='vi'&&(process.env.ANTHROPIC_API_KEY||process.env.OPENAI_API_KEY||process.env.GEMINI_API_KEY)){try{content=await translateToLanguage(content,lang)||content;}catch{}}return {content,action,handled:true};};
 if(/giam gia|uu dai|khuyen mai|discount|promotion|\bdeal\b/.test(f)||/할인/.test(message))return {content:(guestQuestions as any)[lang]?.fixed||guestQuestions.en.fixed,action:{type:'NONE'},handled:true};
 if(/(gap|noi chuyen voi|goi|can|chuyen|cho gap|ket noi)\s+(voi\s+)?(nhan vien|le tan|nguoi that|quan ly|chu quan)|khieu nai|talk to (a |the )?(human|person|staff|someone|manager)|real person|complain/.test(f)){await executeTool('handoff_to_human',{reason:'guest_requested',summary:message},ctx);return done('Dạ em đã báo nhân viên quán rồi ạ 🙏 Anh/chị chờ một chút, nhân viên sẽ nhắn trực tiếp ngay nhé.',{type:'HANDOFF'});}
 const tell=async(reason:string,reply:string)=>{await flagStaff(ctx?.conversation_id,reason+': '+message.slice(0,120));return done(reply);};
 // chào / cảm ơn / xác nhận ngắn: đáp lại tự nhiên, không đọc thực đơn
 if(/^\s*(xin chao|chao|hi|hello|alo|hey|ad oi|shop oi|quan oi|em oi|ban oi)\b[\s!.,a-z]*$/.test(f)&&f.length<30)return done('Dạ em chào anh/chị ạ! Anh/chị cần em hỗ trợ gì ạ?');
 if(/\b(cam on|thank|thanks|tks|cmon)\b/.test(f)&&f.length<40)return done('Dạ không có gì ạ, anh/chị cần thêm gì cứ nhắn em nhé!');
 if(/^\s*(ok|oke|okay|vang|da|u|uh|duoc|dong y|chot|yes)[\s!.a-z]*$/.test(f)&&f.length<20)return tell('Khách đồng ý / xác nhận','Dạ vâng ạ, nhân viên quán sẽ xác nhận lại với anh/chị ngay.');
 const hasTimeOrPeople=/\b\d{1,2}\s*(h|gio|g)\b|\d{1,2}:\d{2}|\b\d{1,2}\s*(nguoi|khach)\b|toi nay|trua nay|ngay mai|\bmai\b|thu [2-7]|chu nhat|\d{1,2}\/\d{1,2}/.test(f);
 if(/dat ban|giu ban|book (a )?table|reservation|con ban|bao nhieu nguoi|may nguoi/.test(f))return hasTimeOrPeople?tell('Khách muốn đặt bàn','Dạ em ghi nhận rồi ạ. Nhân viên quán sẽ kiểm tra bàn và xác nhận với anh/chị ngay.'):done('Dạ anh/chị cho em xin ngày, giờ đến và số người để em giữ bàn ạ.');
 // Khách đã nói món / địa chỉ / SĐT: không đọc lại thực đơn, nhân viên quán xác nhận đơn.
 if(!/thuc don|menu|mon gi|co mon|bao nhieu tien|gia (mon|bao nhieu|ca)|dia chi (cua )?quan|quan (o|nam o) dau/.test(f)&&(/dat mon|goi mon|mang ve|giao|ship|dia chi|\b0\d{8,10}\b|\+\d{9,12}/.test(f)||/\b\d+\s*(phan|ly|to|dia|suat|cai|chai|coc)\b/.test(f)))return tell('Khách muốn đặt món','Dạ em ghi nhận rồi ạ. Nhân viên quán sẽ xác nhận đơn và báo tổng tiền cho anh/chị ngay.');
 if(/thuc don|menu|mon gi|co mon|gia|bao nhieu tien|order/.test(f)&&ctx?.property?.id){
  const menu=await getMenu(ctx.property.id);const groups:Record<string,string[]>={};for(const m of menu)(groups[m.category]||=[]).push(`${m.name}: ${Number(m.price).toLocaleString('vi-VN')}đ`);
  const list=Object.entries(groups).map(([c,xs])=>`${c}\n- ${xs.join('\n- ')}`).join('\n');
  return done(`Dạ thực đơn của quán đây ạ:\n${list}\n\nAnh/chị muốn dùng món nào, tự đến lấy hay để quán giao tận nơi ạ?`,{type:'MENU',data:menu});
 }
 const shop=ctx?.property||{},hhmm=(v:any)=>String(v||'').slice(0,5);
 if(/(may|bao nhieu) gio|gio mo|mo cua|dong cua|opening|open(ing)? hours|what time/.test(f)&&shop.open_time)return done(`Dạ quán mở cửa từ ${hhmm(shop.open_time)} đến ${hhmm(shop.close_time)} mỗi ngày ạ.`);
 if(/dia chi (cua )?quan|quan (o|nam o) dau|o dau vay|where are you|address/.test(f)&&shop.address)return done(`Dạ quán ở ${shop.address} ạ.`);
 // Câu hỏi chưa có dữ liệu: dùng câu chủ quán đã trả lời (cùng chủ đề), chưa có thì ghi lại để chủ quán trả lời — không bịa.
 const topic=ownerTopicOf(message);
 if(topic!=='khac'||/\?|\b(khong|ko|k|hong)\s*(a|em|vay|ha|nhi)?\s*$/.test(f)){
  const known=topic!=='khac'?await ownerAnswer(shop.id,topic):null;if(known)return done(known);
  await recordOpenQuestion(shop.id,ctx?.conversation_id,message,topic);
  return tell('AI chưa trả lời được','Dạ câu này em đã chuyển cho nhân viên quán, nhân viên sẽ trả lời anh/chị ngay ạ.');
 }
 // không hiểu ý khách → không trả lời lạc đề, báo nhân viên
 return tell('AI chưa hiểu ý khách','Dạ em đã báo nhân viên quán, nhân viên sẽ hỗ trợ anh/chị ngay ạ.');
}
export async function providerAgent(message:string,ctx:any){
 const defs=toolDefs.map(({name,description,input_schema})=>({name,description,parameters:input_schema}));
 // Câu chủ nhà đã trả lời: cùng chủ đề, hoặc có từ khoá (≥4 ký tự) trùng với câu khách.
 const words=(message.match(/[\p{L}\p{N}]{4,}/gu)||[]).slice(0,5).map((w:string)=>'%'+w+'%');
 const kb=(await query<any>('select content from public.kb_chunks where property_id=$1 and (source=$2 or content ilike any($3::text[])) order by id desc limit 5',[ctx.property.id,'owner_answer:'+ownerTopicOf(message),words])).rows;
 const language=ctx.conversation_id?await guestLanguage(ctx.conversation_id):'vi';
 const prompt=systemPrompt(ctx.property)+`\nReply in the guest's language (${language}); preserve all property rules and use only verified facts.`+(kb.length?'\nOwner-provided answers (use only when relevant; do not infer beyond them):\n'+kb.map((x:any)=>x.content).join('\n'):'');
 if(process.env.ANTHROPIC_API_KEY){const {default:Anthropic}=await import('@anthropic-ai/sdk');const client=new Anthropic({apiKey:process.env.ANTHROPIC_API_KEY});let msgs:any[]=await chatHistory(ctx,message);for(let i=0;i<5;i++){const r=await client.messages.create({model:process.env.LLM_MODEL||'claude-haiku-5-5',max_tokens:900,system:prompt,messages:msgs,tools:toolDefs as any});const blocks=r.content as any[];const calls=blocks.filter((x:any)=>x.type==='tool_use');if(!calls.length)return {content:blocks.filter((x:any)=>x.type==='text').map((x:any)=>x.text).join(''),action:ctx.actionFromTools};msgs=[...msgs,{role:'assistant',content:blocks}];const results=[];for(const c of calls){const result=await executeTool(c.name,c.input,ctx);ctx.actionFromTools=actionFor(c.name,result);results.push({type:'tool_result',tool_use_id:c.id,content:JSON.stringify(result)});}msgs=[...msgs,{role:'user',content:results}];}throw new Error('Agent reached tool call limit');}
 if(process.env.OPENAI_API_KEY){const {default:OpenAI}=await import('openai');const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY});let msgs:any[]=[{role:'system',content:prompt},...await chatHistory(ctx,message)];for(let i=0;i<5;i++){const r=await client.chat.completions.create({model:process.env.LLM_MODEL||'gpt-4o-mini',messages:msgs,tools:defs.map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:t.parameters}})) as any});const m=r.choices[0].message;const calls=(m.tool_calls||[]) as any[];if(!calls.length)return {content:m.content||'',action:ctx.actionFromTools};msgs.push(m as any);for(const call of calls){const result=await executeTool(call.function.name,JSON.parse(call.function.arguments),ctx);ctx.actionFromTools=actionFor(call.function.name,result);msgs.push({role:'tool',tool_call_id:call.id,content:JSON.stringify(result)});}}throw new Error('Agent reached tool call limit');}
 const geminiKey=process.env.GEMINI_API_KEY||process.env.GCP_API_KEY;
 if(geminiKey){try{const {GoogleGenAI}=await import('@google/genai');const client=new GoogleGenAI({apiKey:geminiKey});let contents:any[]=(await chatHistory(ctx,message)).map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]}));for(let i=0;i<5;i++){const r=await client.models.generateContent({model:process.env.LLM_MODEL||'gemini-3.5-flash-lite',contents,config:{systemInstruction:prompt,tools:[{functionDeclarations:defs as any}]}});const calls=r.functionCalls||[];if(!calls.length)return {content:r.text||'',action:ctx.actionFromTools};const parts=[];for(const call of calls){const result=await executeTool(call.name||'',call.args||{},ctx);ctx.actionFromTools=actionFor(call.name||'',result);parts.push({functionResponse:{name:call.name,response:{result}}});}contents=[...contents,{role:'model',parts:r.candidates?.[0]?.content?.parts||[]},{role:'user',parts}];}throw new Error('Agent reached tool call limit');}catch(error){console.error('Gemini provider unavailable, using fallback',error);return mockAgent(message,ctx);}}
 return mockAgent(message,ctx);
}
function actionFor(name:string,result:any){if(name==='get_menu')return {type:'MENU',data:result};if(name==='check_tables')return {type:'TABLES',data:result};if(name==='book_table')return {type:'BOOKING',data:result};if(name==='create_order')return {type:'ORDER',data:result};if(name==='handoff_to_human'&&!result?.noted)return {type:'HANDOFF',data:result};return {type:'NONE'};}
