import {query} from '../db.js';
import {broadcast} from '../channels/events.js';
import {getProfile,missingProfile} from './profile.js';

export type SummaryDetail={label:string;value:string};
export type ConversationSummary={conversation_id:string;headline:string;intent:string;details:SummaryDetail[];questions:string[];concerns:string[];next_action:string;sentiment:'positive'|'neutral'|'negative';source:string;updated_at:string};
const intentLabels=['Đặt phòng','Hỏi giá','Hỏi thông tin','Đổi/huỷ đặt phòng','Khiếu nại','Khác'];
const formatDate=(v:any)=>{if(!v)return '';const d=String(v).slice(0,10).match(/^(\d{4})-(\d{2})-(\d{2})$/);return d?`${d[3]}/${d[2]}/${d[1]}`:new Date(v).toLocaleDateString('en-GB',{timeZone:'UTC'});};
const has=(s:string,re:RegExp)=>re.test(s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase());
const fold=(s:any)=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').replace(/[đĐ]/g,'d').toLowerCase();
const money=(v:any,currency='VND')=>{const n=Number(v);if(!Number.isFinite(n))return '';return currency==='VND'?`${n.toLocaleString('vi-VN')}đ`:`${n.toLocaleString('en-US')} ${currency}`;};
const short=(s:string,n=80)=>{const t=s.replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n-1)+'…':t;};
export type SummaryContext={services?:any[];property?:any;rooms?:any[]};
const dm=(iso:string)=>`${iso.slice(8,10)}/${iso.slice(5,7)}`;
// Tiện ích chưa có trong dữ liệu hệ thống → nêu đúng chủ đề để lễ tân kiểm tra, không bịa.
const AMENITIES:[RegExp,string][]=[[/dau xe|do xe|gui xe|bai xe|parking|o to|xe may/,'chỗ đậu xe'],[/wifi|wi-fi|internet|mang/,'wifi'],[/an sang|breakfast|bua sang/,'bữa sáng'],[/bep|nau an|kitchen/,'bếp nấu ăn'],[/ho boi|be boi|pool/,'hồ bơi'],[/giat|laundry/,'giặt ủi'],[/dieu hoa|may lanh|nong lanh|may say|tivi|\btv\b|thang may|sac xe/,'tiện nghi trong phòng']];
// Gợi ý trả lời đúng trọng tâm câu khách vừa hỏi, dựa trên dữ liệu thật của cơ sở lưu trú.
// Luôn là câu trả lời/việc cần làm cụ thể — không chép lại câu hỏi của khách.
export async function answerHint(question:string,ctx:SummaryContext={}):Promise<string>{
 const q=fold(question),words=new Set(q.match(/[a-z0-9]+/g)||[]),cur=ctx.property?.currency||'VND',rooms=ctx.rooms||[],p=ctx.property||{};
 const hhmm=(t:any)=>String(t).slice(0,5);
 const service=(ctx.services||[]).find(s=>{const w=(fold(s.name).match(/[a-z0-9]+/g)||[]) as string[];if(!w.length)return false;if(q.includes(w.join(' ')))return true;const hit=w.filter(x=>words.has(x)).length;return hit>=Math.min(2,w.length)&&hit/w.length>=0.5;});
 const isAirport=/san bay|airport|dua don|pick ?up|don khach/.test(q);
 if(/giam gia|khuyen mai|discount|bot gia|uu dai|voucher|sale/.test(q))return 'Trả lời: bên em hiện không áp dụng giảm giá, giá phòng theo bảng niêm yết; mời khách cho ngày ở để báo giá chính xác.';
 if(service){const price=money(service.price,cur),unit=service.unit?`/${service.unit}`:'';const pickup=isAirport||/san bay|airport|dua don/.test(fold(service.name));return `Trả lời: có ${service.name.toLowerCase()}${price?`, giá ${price}${unit}`:''}, rồi hỏi khách có muốn đặt không. Khách đồng ý mới hỏi ${pickup?'ngày đến, giờ hạ cánh và số người':'thời gian cần dùng'}.`;}
 if(isAirport)return 'Trả lời: hiện chưa có dịch vụ đưa đón sân bay; gợi ý khách đi taxi/Grab hoặc xe buýt sân bay (kiểm tra lại với chủ nhà nếu cần).';
 // Hỏi còn phòng: có ngày thì kiểm tra phòng trống thật và báo kết quả.
 if(/con phong|het phong|phong trong|available|co phong|con cho|trong phong|dat duoc/.test(q)){
  const {inferDates}=await import('./agent.js');const dates=inferDates(question);
  if(dates&&p.id){
   const {matchRoom}=await import('./extract.js');const n=Number((question.match(/(\d+)\s*(?:người|nguoi|khách|khach|pax)/i)||[])[1])||2;
   const {checkAvailableRooms}=await import('./availability.js');
   try{
    const list:any[]=await checkAvailableRooms(p.id,dates.check_in,dates.check_out,n,0) as any[];const want=matchRoom(rooms as any,question);
    const span=`${dm(dates.check_in)}→${dm(dates.check_out)}`;
    if(want){const hit=list.find(r=>(r.room_type_id||r.id)===want.room_type_id||r.name===want.name);if(hit)return `Trả lời: ${hit.name} còn trống ${span} cho ${n} người, giá ${money(hit.total_price,cur)}; mời khách giữ phòng.`;return list.length?`Trả lời: ${want.name} đã hết ${span}; gợi ý phòng còn trống: ${list.map(r=>`${r.name} ${money(r.total_price,cur)}`).join(', ')}.`:`Trả lời: ${span} đã kín phòng; hỏi khách có linh hoạt ngày khác không.`;}
    return list.length?`Trả lời: ${span} cho ${n} người còn ${list.map(r=>`${r.name} ${money(r.total_price,cur)}`).join(', ')}; mời khách chọn phòng.`:`Trả lời: ${span} đã kín phòng; hỏi khách có linh hoạt ngày khác không.`;
   }catch{}
  }
  return 'Cần ngày nhận/trả phòng và số người để kiểm tra phòng trống — hỏi khách các thông tin này rồi báo phòng còn.';
 }
 if(/thu cung|cho meo|\bmeo\b|\bpet/.test(q)&&rooms.length){const ok=rooms.filter(r=>r.pets_allowed);return ok.length?`Trả lời: nhận thú cưng ở ${ok.map(r=>r.name).join(', ')}${ok.length<rooms.length?' (các phòng khác không nhận)':''}.`:'Trả lời: hiện bên em chưa nhận thú cưng.';}
 if(/\b(check ?in|nhan phong)\b/.test(q)&&p.check_in_time)return `Trả lời: nhận phòng từ ${hhmm(p.check_in_time)}${p.check_out_time?`, trả phòng trước ${hhmm(p.check_out_time)}`:''}.`;
 if(/\b(check ?out|tra phong)\b/.test(q)&&p.check_out_time)return `Trả lời: trả phòng trước ${hhmm(p.check_out_time)}; muốn ở muộn thì kiểm tra với chủ nhà.`;
 const amen=AMENITIES.find(([re])=>re.test(q));if(amen)return `Hệ thống chưa có thông tin về ${amen[1]} — kiểm tra với chủ nhà rồi trả lời khách, không tự đoán.`;
 if(/\b(dia chi|o dau|cho nao|address|where|location|chi duong)\b/.test(q)&&p.address)return `Trả lời: địa chỉ ${p.address} (gửi kèm link bản đồ nếu có).`;
 if(/\b(gia|bao nhieu|price|cost|how much)\b/.test(q))return rooms.length?`Trả lời giá tham khảo: ${rooms.map(r=>`${r.name} từ ${money(r.base_price,cur)}/đêm`).join('; ')}; xin ngày ở và số người để báo giá chính xác.`:'Xin khách ngày nhận/trả phòng và số người để báo giá chính xác.';
 const tagged=rooms.filter(r=>(r.tags||[]).some((t:string)=>{const f=fold(t);return f.length>=3&&q.includes(f);}));
 if(tagged.length)return `Trả lời: phù hợp với ${tagged.map(r=>`${r.name} (${money(r.base_price,cur)}/đêm)`).join(', ')}; hỏi ngày ở để kiểm tra phòng trống.`;
 if(/loai phong|phong nao|phong gi|cac phong|nhung phong/.test(q)&&rooms.length)return `Trả lời: có ${rooms.map(r=>`${r.name} (tối đa ${r.max_adults} người, từ ${money(r.base_price,cur)})`).join('; ')}.`;
 return 'Hệ thống chưa có dữ liệu cho câu khách đang hỏi — kiểm tra với chủ nhà rồi trả lời trực tiếp cho khách.';
}
// Tin cuối là của bên mình và đang hỏi khách → nói rõ đang chờ khách điều gì (không chép nguyên câu hỏi).
function waitingFor(text:string):string{
 const t=String(text||'');
 if(/đã chuyển yêu cầu (huỷ|đổi)|passed your (cancellation|change) request/i.test(t))return 'Khách muốn huỷ/đổi đặt phòng — tra đặt phòng theo mã hoặc tên + SĐT khách gửi, rồi xử lý và báo lại khách.';
 if(/có muốn em đặt xe đón|book the pickup/i.test(t))return 'Đã báo giá đưa đón — chờ khách xác nhận có đặt xe đón không; khách đồng ý mới hỏi ngày đến, giờ hạ cánh và số người.';
 if(/có muốn em đặt dịch vụ/i.test(t))return 'Đã báo giá dịch vụ — chờ khách xác nhận có đặt không.';
 if(/giờ hạ cánh|landing time/i.test(t))return 'Chờ khách gửi ngày đến, giờ hạ cánh và số người để sắp xếp xe đón.';
 if(/30 ngày|30 days/i.test(t))return 'Chờ khách đồng ý gửi ảnh giấy tờ (không bắt buộc).';
 if(/ưng phòng nào|chọn phòng|which room would you like/i.test(t))return 'Đã báo phòng trống — chờ khách chọn phòng để giữ.';
 const need=[/họ (và )?tên|full name/i.test(t)&&'họ tên',/số điện thoại|phone/i.test(t)&&'số điện thoại',/quốc tịch|người Việt Nam hay|nationality/i.test(t)&&'quốc tịch'].filter(Boolean);
 if(need.length)return `Chờ khách gửi ${need.join(', ')} để giữ phòng.`;
 if(/ngày (nào|ở|nhận)|mấy người|bao nhiêu (người|khách)|which dates|how many guests/i.test(t))return 'Chờ khách cho ngày nhận/trả phòng và số người, rồi kiểm tra phòng trống.';
 if(/mấy giờ|tới khoảng/i.test(t))return 'Chờ khách báo giờ đến để chuẩn bị phòng.';
 return 'Đã trả lời khách — chờ khách phản hồi.';
}
async function ruleSummary(id:string,messages:any[],profile:any,reservation:any,ctx:SummaryContext={}){
 const guests=messages.filter(m=>m.role==='guest'),text=guests.map(m=>String(m.content||'')).join('\n'),last=guests.at(-1)?.content||'',norm=text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase();
 let intent='Khác';if(has(norm,/\b(cancel|cancellation|change|reschedule|huy|doi lich|doi ngay)\b/))intent='Đổi/huỷ đặt phòng';else if(has(norm,/\b(complaint|problem|issue|khiếu nại|khong hai long)\b/))intent='Khiếu nại';else if(has(norm,/\b(price|cost|how much|gia|bao nhieu tien)\b/))intent='Hỏi giá';else if(has(norm,/\b(book|booking|reserve|reservation|dat phong|muon dat|coc|deposit)\b/))intent='Đặt phòng';else if(guests.length)intent='Hỏi thông tin';
 const details:SummaryDetail[]=[];
 if(profile?.full_name)details.push({label:'Họ và tên',value:String(profile.full_name)});
 if(profile?.phone)details.push({label:'Số điện thoại',value:String(profile.phone)});
 if(profile?.country)details.push({label:'Quốc tịch',value:String(profile.country).trim()});
 if(profile?.id_type)details.push({label:'Giấy tờ tùy thân',value:profile.id_type==='cccd'?'CCCD':'Hộ chiếu'});
 if(reservation){details.push({label:'Mã đặt phòng',value:String(reservation.code)});details.push({label:'Ngày nhận phòng',value:formatDate(reservation.check_in)});details.push({label:'Ngày trả phòng',value:formatDate(reservation.check_out)});}
 const outbound=messages.filter(m=>m.role==='ai'||m.role==='staff');const stop=new Set<string>(['phong','room','co','is','are','the','does','have','bao','gom','an','khong','what','how','can','you','minh','toi','ban','cho','em','a','gi','nao','khong']);
 const answered=(question:any)=>{const t=new Date(question.created_at).getTime();const words=(String(question.content||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase().match(/[a-z0-9]{3,}/g)||[]) as string[];const key=words.filter((w:string)=>!stop.has(w));return outbound.some(m=>new Date(m.created_at).getTime()>t&&key.some(w=>{const reply=(String(m.content||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase().match(/[a-z0-9]{3,}/g)||[]) as string[];return reply.includes(w);}));};
 const questions=[...new Set(guests.filter(m=>/[?？]/.test(String(m.content||''))&&!answered(m)).map(m=>String(m.content).trim()).filter(Boolean))].slice(-5);
 const concerns:string[]=[];if(has(norm,/\b(angry|upset|bad|terrible|complaint|frustrated|huy|hoan tien|khong hai long|khieu nai)\b/))concerns.push('Khách có thể đang gặp vấn đề cần được hỗ trợ.');
 // Ưu tiên trả lời câu khách đang hỏi; chỉ xin thông tin lưu trú khi không còn câu hỏi treo.
 const missing=missingProfile(profile);let next_action='Trả lời câu hỏi gần nhất của khách.';const lastMsg=messages.at(-1),lastAsk=lastMsg&&lastMsg.role!=='guest'?String(lastMsg.content||'').split(/(?<=[.!?])\s+|\n+/).map(s=>s.trim()).filter(s=>/\?|cho em xin|vui lòng|gửi giúp|could you|please (send|share)/i.test(s)).at(-1)||'':'';
 const booking=Boolean(reservation)||intent==='Đặt phòng'||intent==='Đổi/huỷ đặt phòng';
 const lastOutText=String([...messages].reverse().find(m=>m.role!=='guest')?.content||'');
 const depositDue=outbound.some(m=>/sẽ gửi mã QR đặt cọc|send you the deposit QR/i.test(String(m.content||'')))&&!outbound.some(m=>/mã QR đặt cọc \d|Em gửi mã QR đặt cọc|Here is the deposit QR/i.test(String(m.content||'')));
 if(depositDue)next_action=`Khách đã chốt phòng và gửi đủ thông tin: bấm "Tích hợp" rồi tạo và gửi QR đặt cọc cho khách.${questions.length?` Ngoài ra — ${await answerHint(questions.at(-1)!,ctx)}`:''}`;
 else if(/lễ tân bên em sẽ xác nhận xe/i.test(lastOutText))next_action='Sắp xếp xe đón sân bay theo ngày/giờ khách vừa gửi, rồi nhắn khách xác nhận xe.';
 else if(questions.length)next_action=await answerHint(questions.at(-1)!,ctx);else if(lastAsk)next_action=waitingFor(lastAsk);else if(!booking)next_action=guests.length?'Hỏi khách có cần hỗ trợ thêm gì, hoặc mời khách cho biết ngày lưu trú nếu muốn đặt phòng.':next_action;else if(!profile?.full_name)next_action='Hỏi họ và tên người nhận phòng.';else if(!profile?.phone)next_action='Xin số điện thoại để liên hệ khi nhận phòng.';else if(!profile?.country)next_action='Hỏi quốc tịch để chuẩn bị khai báo lưu trú.';else if(!profile?.id_type)next_action='Hỏi khách sẽ dùng CCCD hay hộ chiếu.';else if(missing.length)next_action='Xin xác nhận đồng ý và nhận ảnh giấy tờ lưu trú.';else if(!reservation)next_action='Xác nhận ngày lưu trú và liên kết đặt phòng.';
 let headline='Khách đang trao đổi về nhu cầu lưu trú.';if(intent==='Đặt phòng')headline='Khách muốn đặt phòng và đang trao đổi thông tin lưu trú.';else if(intent==='Hỏi giá')headline='Khách đang hỏi giá phòng và chi phí lưu trú.';else if(intent==='Đổi/huỷ đặt phòng')headline='Khách muốn thay đổi hoặc huỷ đặt phòng.';else if(intent==='Khiếu nại')headline='Khách đang cần hỗ trợ về một vấn đề trong trải nghiệm lưu trú.';else if(questions.length)headline=`Khách đang hỏi thông tin: ${questions.at(-1)!.replace(/[?？]+$/,'')}.`;else if(guests.length)headline=`Khách đang cần tư vấn về lưu trú: ${String(last).replace(/[?？]+$/,'').slice(0,100)}.`;
 const sentiment=has(norm,/\b(angry|upset|bad|terrible|complaint|frustrated|buc|te|khong hai long)\b/)?'negative':has(norm,/\b(thank|thanks|great|good|love|cam on|tot|tuyet)\b/)?'positive':'neutral';
 return {conversation_id:id,headline,intent:intentLabels.includes(intent)?intent:'Khác',details,questions,concerns,next_action,sentiment,source:'rules'};
}
async function modelSummary(messages:any[],fallback:any,ctx:SummaryContext={}){
 const facts=[ctx.property?.check_in_time?`Giờ nhận phòng: ${String(ctx.property.check_in_time).slice(0,5)}`:'',ctx.property?.check_out_time?`Giờ trả phòng: ${String(ctx.property.check_out_time).slice(0,5)}`:'',ctx.property?.address?`Địa chỉ: ${ctx.property.address}`:'',`Dịch vụ đang có: ${(ctx.services||[]).map(s=>`${s.name} ${money(s.price,ctx.property?.currency||'VND')}${s.unit?'/'+s.unit:''}`).join('; ')||'không có'}`].filter(Boolean).join('\n');
 const key=process.env.OPENAI_API_KEY;if(!key)return fallback;
 const transcript=messages.slice(-24).map(m=>`${m.role}: ${String(m.content||'').slice(0,1000)}`).join('\n');
 try{const response=await fetch((process.env.OPENAI_BASE_URL||'https://api.openai.com/v1')+'/chat/completions',{method:'POST',headers:{authorization:`Bearer ${key}`,'content-type':'application/json'},body:JSON.stringify({model:process.env.SUMMARY_MODEL||'gpt-4o-mini',temperature:0,response_format:{type:'json_object'},messages:[{role:'system',content:`Tóm tắt hội thoại khách lưu trú bằng tiếng Việt. Trả JSON có headline (một câu), intent (chỉ một trong: ${intentLabels.join(', ')}), details (mảng object label/value với nhãn tiếng Việt), questions (các câu hỏi khách chưa được trả lời), concerns, next_action và sentiment positive|neutral|negative. Không bịa dữ kiện.
next_action là gợi ý ngắn (1–2 câu) cho lễ tân, phải là CÂU TRẢ LỜI/VIỆC CẦN LÀM cụ thể, tuyệt đối không chép lại câu hỏi của khách: nếu khách còn câu hỏi chưa được trả lời thì viết "Trả lời: <nội dung trả lời bằng dữ liệu cơ sở bên dưới, nêu giá nếu có>". Với dịch vụ (vd. đưa đón sân bay): báo giá rồi hỏi khách có muốn đặt không; khách đồng ý mới hỏi giờ hạ cánh, số người. Nếu đang chờ khách thì nói rõ đang chờ khách điều gì. Chỉ xin họ tên/SĐT/giấy tờ khi khách đã chốt đặt phòng hoặc không còn câu hỏi treo. Nếu dữ liệu không có thông tin khách hỏi thì gợi ý kiểm tra với chủ nhà, không bịa.
Dữ liệu cơ sở:
${facts}`},{role:'user',content:transcript}]}),signal:AbortSignal.timeout(10_000)});if(!response.ok)return fallback;const data:any=await response.json(),parsed=JSON.parse(data.choices?.[0]?.message?.content||'{}');const details=Array.isArray(parsed.details)?parsed.details.map((d:any)=>typeof d==='string'?{label:'Thông tin',value:d}:{label:String(d.label||'Thông tin'),value:String(d.value||'')}):fallback.details;return {...fallback,...parsed,conversation_id:fallback.conversation_id,intent:intentLabels.includes(parsed.intent)?parsed.intent:fallback.intent,details,questions:Array.isArray(parsed.questions)?parsed.questions:fallback.questions,source:'openai'};}catch{return fallback;}
}
export async function refreshSummary(conversationId:string){
 const messages=(await query<any>("select role,trim(concat_ws(' ',nullif(content,''),nullif(transcript,''))) as content,created_at from public.messages where conversation_id=$1 and role in ('guest','ai','staff') and delivery_status is distinct from 'draft' order by created_at,id",[conversationId])).rows;
 const profile=await getProfile(conversationId),reservation=(await query<any>('select r.code,r.status,r.check_in,r.check_out,r.total,p.currency from public.reservations r join public.properties p on p.id=r.property_id where r.conversation_id=$1 order by r.created_at desc limit 1',[conversationId])).rows[0];
 const property=(await query<any>('select p.id,p.name,p.address,p.currency,p.check_in_time,p.check_out_time from public.properties p join public.conversations c on c.property_id=p.id where c.id=$1',[conversationId])).rows[0];
 const services=property?(await query<any>('select name,price,unit from public.services where property_id=$1 and is_active',[property.id])).rows:[];
 const rooms=property?(await query<any>('select id room_type_id,name,max_adults,base_price,tags,pets_allowed from public.room_types where property_id=$1 and is_active order by base_price',[property.id])).rows:[];
 const ctx:SummaryContext={services,property,rooms};
 const summary=await modelSummary(messages,await ruleSummary(conversationId,messages,profile,reservation,ctx),ctx);
 const saved=(await query<any>(`insert into public.conversation_summaries(conversation_id,headline,intent,details,questions,concerns,next_action,sentiment,source,updated_at) values($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7,$8,$9,now()) on conflict(conversation_id) do update set headline=excluded.headline,intent=excluded.intent,details=excluded.details,questions=excluded.questions,concerns=excluded.concerns,next_action=excluded.next_action,sentiment=excluded.sentiment,source=excluded.source,updated_at=now() returning *`,[conversationId,summary.headline,summary.intent,JSON.stringify(summary.details),JSON.stringify(summary.questions),JSON.stringify(summary.concerns),summary.next_action,summary.sentiment,summary.source])).rows[0];
 const payload={...saved,details:saved.details,questions:saved.questions,concerns:saved.concerns};broadcast('summary.updated',payload);return payload as ConversationSummary;
}
export async function getSummary(conversationId:string){return (await query<any>('select * from public.conversation_summaries where conversation_id=$1',[conversationId])).rows[0]||null;}
