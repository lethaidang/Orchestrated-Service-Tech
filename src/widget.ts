const script=document.currentScript as HTMLScriptElement|null;
const key=script?.dataset.key||'';const api='/api/v1';
const mode=script?.dataset.mode||'floating';const target=script?.dataset.target?document.querySelector(script.dataset.target):null;const inline=mode==='inline'&&!!target;
// data-fill="1": inline panel fills its container's height (used inside the ChatOST pane) so the composer is always on screen.
const fill=inline&&script?.dataset.fill==='1';
const host=document.createElement('div');host.className=(inline?'hostia-inline':'hostia-floating')+(fill?' fill':'');(inline?target!:document.body).append(host);const shadow=host.attachShadow({mode:'open'});
// Bảng màu chung với index.html + public/chatost.css: xanh đậm thương hiệu, nền trắng – xám nhạt, viền mảnh.
const colors=`:host{display:block;width:100%;--primary:#0b2b2a;--primary-2:#0e7c74;--primary-hover:#095e57;--tint:#ddf3f0;--background:#f2f8f6;--surface:#fff;--border:#cde4e0;--text:#0b2b2a;--muted:#3a5553;--accent:#2cc4b8;--success:#0b6b38;--success-bg:#e6f6ed;--warning:#8a4b06;--warning-bg:#fff4e0;--danger:#a12a2a;--danger-bg:#fdeeec;font:14px/1.5 "Be Vietnam Pro",system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--text)}
*{box-sizing:border-box}button,input{font:inherit}
button{cursor:pointer;border:0;border-radius:10px;padding:10px 14px;background:var(--accent);color:#062b29;font-weight:600;transition:background .15s,opacity .15s}
button:hover:not(:disabled){background:#20b4a9}button:disabled{opacity:.55;cursor:progress}
:focus-visible{outline:2px solid var(--primary-2);outline-offset:2px}
.launcher{position:fixed;right:24px;bottom:24px;width:60px;height:60px;border-radius:50%;background:var(--primary);color:#fff;font-size:25px;box-shadow:0 8px 25px #0003;z-index:2147483647}.launcher:hover:not(:disabled){background:var(--primary-hover)}
.panel{position:fixed;right:24px;bottom:96px;width:380px;height:560px;background:var(--background);border:1px solid var(--border);border-radius:16px;box-shadow:0 18px 60px #0003;display:none;overflow:hidden;z-index:2147483647}
.panel.open{display:flex;flex-direction:column}
.panel.inline{position:relative;inset:auto;width:min(760px,100%);height:620px;max-width:100%;margin:0 auto;display:flex;flex-direction:column;border-radius:16px;z-index:auto;box-shadow:0 14px 36px #123d4514}
.head{display:flex;align-items:center;gap:10px;padding:13px 18px;background:var(--primary);color:#fff;font-weight:700}
.head small{display:block;color:#a9c9c3;font-size:12px;font-weight:500}
.head .close{margin-left:auto;width:32px;height:32px;padding:0;border-radius:8px;background:transparent;color:#cfe7e1;font-size:16px;line-height:1}
.head .close:hover{background:#ffffff1f}
.dot{flex:none;width:9px;height:9px;border-radius:50%;background:#34d399;box-shadow:0 0 0 3px #34d39933}
.steps{display:flex;gap:4px;margin:0;padding:9px 14px;list-style:none;border-bottom:1px solid var(--border);background:var(--surface);font-size:11.5px;font-weight:600;color:var(--muted)}
.steps[hidden]{display:none}
.steps li{flex:1;display:flex;align-items:center;gap:6px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.steps li::before{content:attr(data-n);flex:none;display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:#eef2f2;font-size:10.5px}
.steps li.done{color:var(--primary-2)}.steps li.done::before{content:"✓";background:var(--tint);color:var(--primary-2)}
.steps li.now{color:var(--text)}.steps li.now::before{background:var(--primary-2);color:#fff}
.scroll{flex:1;min-height:0;overflow:auto;padding:16px}
.scroll::-webkit-scrollbar{width:6px}
.scroll::-webkit-scrollbar-thumb{border-radius:99px;background:#0f2a3029}
.msg{margin:0 0 10px;padding:10px 13px;border:1px solid var(--border);border-radius:14px;border-top-left-radius:4px;background:var(--surface);max-width:88%;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 1px 2px #0f2a300d;animation:msgIn .18s ease-out both}
@keyframes msgIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
.user{margin-left:auto;border-color:#d3e7e0;border-radius:14px;border-top-right-radius:4px;background:var(--tint)}
.typing{display:flex;gap:4px;width:max-content;padding:13px 15px}
.typing i{width:7px;height:7px;border-radius:50%;background:#9fb3b0;animation:blink 1.2s infinite both}.typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}
@keyframes blink{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
.quick{display:flex;flex-wrap:wrap;gap:7px;margin:-2px 0 12px}
.quick button{padding:7px 12px;border:1px solid #cfe3da;border-radius:99px;background:var(--surface);color:var(--primary-2);font-size:13px}
.quick button:hover:not(:disabled){background:var(--tint)}
.payment,.confirmed{min-width:0;overflow-wrap:anywhere;margin-bottom:10px;padding:14px;border:1px solid var(--border);border-radius:14px;background:var(--surface);box-shadow:0 1px 3px #0f2a300f}
.payment{display:grid;gap:6px;justify-items:start}.payment b{font-size:15px}.payment p{margin:0}
.payment img:not(.attachment){padding:8px;border:1px solid var(--border);border-radius:12px;background:#fff}
.confirmed{border-color:#bfe6d0;background:var(--success-bg)}.confirmed h3{margin:0 0 4px;color:var(--success);font-size:16px}.confirmed p{margin:4px 0 0}
.attachment{display:block;max-width:100%;height:auto;margin-top:8px;border-radius:10px}.attachment.payment-card{width:min(220px,100%);aspect-ratio:560/640;object-fit:contain}.attachment.qr-fallback{width:150px;height:150px}
.attachment-audio{display:block;width:240px;max-width:100%;height:40px;margin-top:6px}
.attachment-link{display:block;color:var(--primary-2);overflow-wrap:anywhere}
.payment img{max-width:100%;height:auto}
.muted{color:var(--muted);font-size:12px}
.foot{display:flex;padding:11px 12px;border-top:1px solid var(--border);gap:8px;background:var(--surface)}
.foot input{min-width:0;flex:1;border:1px solid var(--border);border-radius:10px;padding:10px 12px;background:var(--background);color:var(--text)}
.foot input:focus{outline:0;border-color:var(--primary-2);background:#fff;box-shadow:0 0 0 3px #1f6b6229}
.count{margin-bottom:10px;padding:9px 12px;border:1px solid #f3d19c;border-radius:10px;background:var(--warning-bg);color:var(--warning);font-weight:700}
@media(max-width:480px){.panel{inset:0;width:100vw;height:100dvh;border-radius:0}.panel.inline{inset:auto;width:100%;height:80vh;min-height:460px;border-radius:12px}.launcher{right:16px;bottom:16px}.steps li span{display:none}}
@media(prefers-reduced-motion:reduce){.typing i,.msg{animation:none}}
:host(.fill){height:100%}.panel.inline.fill{width:100%;height:100%;min-height:0;margin:0;border:0;border-radius:0;box-shadow:none}.fill .scroll{overscroll-behavior:contain}`;
shadow.innerHTML=`<style>${colors}</style>${inline?'':`<button class="launcher" aria-label="Mở chat">✉</button>`}<section class="panel ${inline?'inline open':''}${fill?' fill':''}"><header class="head"><i class="dot" aria-hidden="true"></i><div>ChatOST Bistro · Đặt món & đặt bàn<small>Thường trả lời ngay</small></div>${inline?'':`<button type="button" class="close" aria-label="Đóng chat">✕</button>`}</header><ol class="steps" hidden aria-label="Tiến trình đơn"><li data-n="1"><span>Chọn món</span></li><li data-n="2"><span>Lên đơn</span></li><li data-n="3"><span>Thanh toán</span></li><li data-n="4"><span>Hoàn tất</span></li></ol><div class="scroll" aria-live="polite"></div><form class="foot"><input placeholder="Nhắn tin…" aria-label="Tin nhắn"><button>Gửi</button></form></section>`;
const q=(s:string)=>shadow.querySelector(s)! as HTMLElement;const panel=q('.panel'),scroll=q('.scroll'),input=q('.foot input') as HTMLInputElement,sendBtn=q('.foot button') as HTMLButtonElement;let conversation='',state='greeting',lastMessageId=0;
try{conversation=localStorage.getItem('hostia_conversation')||'';}catch{}
function save(){try{localStorage.setItem('hostia_conversation',conversation);}catch{}}
// Chỉ hiện đúng nội dung tin nhắn — không gắn thẻ ưu đãi / lịch trình tự chế (quy tắc chủ nhà: không giảm giá, không bịa).
function add(text:string,cls=''){const n=el('div','msg '+cls);richText(n,text.trim());scroll.append(n);scroll.scrollTop=scroll.scrollHeight;return n;}
// AI hay viết **in đậm** kiểu markdown: hiện thành chữ đậm thay vì để lộ dấu ** (chỉ tạo text node / <b>, không dùng innerHTML)
function richText(n:HTMLElement,text:string){text.split(/\*\*(.+?)\*\*/g).forEach((part,i)=>{if(part)n.append(i%2?el('b','',part):document.createTextNode(part));});}
function el(tag:string,cls:string,text=''){const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;}
// Tiến trình đặt phòng: 1 Chọn phòng · 2 Giữ phòng · 3 Đặt cọc · 4 Xác nhận
function setStep(n:number){const steps=q('.steps');steps.hidden=false;steps.querySelectorAll('li').forEach((li,i)=>{li.classList.toggle('done',i+1<n||n===4);li.classList.toggle('now',i+1===n&&n!==4);});}
// Nút đang gọi API: khoá lại + đổi chữ để khách không bấm đúp
async function busy<T>(b:HTMLButtonElement,label:string,fn:()=>Promise<T>){const old=b.textContent;b.disabled=true;b.textContent=label;try{return await fn();}finally{b.disabled=false;b.textContent=old;}}
function renderAttachment(parent:HTMLElement,a:any){if(a?.type==='payment'||a?.action==='DISPLAY_PAYMENT'){const card=el('article','payment');card.append(el('b','','Thanh toán đơn'));setStep(3);if(a.amount)card.append(el('p','',`${Number(a.amount).toLocaleString('vi-VN')} ₫ · ${a.description||''}`));if(a.image_url){const link=el('a','attachment-link','Xem thẻ thanh toán') as HTMLAnchorElement;link.href=a.image_url;link.target='_blank';link.rel='noopener noreferrer';const im=document.createElement('img');im.src=a.image_url;im.alt='Thẻ thanh toán';im.className='attachment payment-card';link.append(im);card.append(link);}else if(a.qr_data_url){const im=document.createElement('img');im.src=a.qr_data_url;im.alt='Mã QR thanh toán';im.className='attachment qr-fallback';card.append(im);}parent.append(card);return;}const url=String(a?.url||a?.image_url||'');if(!url||(!url.startsWith('/media/')&&!/^https:\/\//i.test(url)))return;if(a?.type==='audio'||String(a?.mime||'').startsWith('audio/')){const au=document.createElement('audio');au.controls=true;au.preload='metadata';au.src=url;au.className='attachment-audio';parent.append(au);return;}const link=el('a','attachment-link',a.name||'Mở tệp') as HTMLAnchorElement;link.href=url;link.target='_blank';link.rel='noopener noreferrer';if(String(a.mime||'').startsWith('image/')){const im=document.createElement('img');im.src=url;im.alt=a.name||'Hình ảnh';im.className='attachment';link.textContent='';link.append(im);}parent.append(link);}
function addStoredMessage(message:any){const box=el('div','msg '+(message.role==='guest'?'user':''));richText(box,String(message.content||''));for(const a of message.attachments||[])renderAttachment(box,a);scroll.append(box);scroll.scrollTop=scroll.scrollHeight;}
async function pollMessages(){if(!conversation)return;try{const rows=await apiCall(`/chat/messages?conversation_id=${encodeURIComponent(conversation)}&external_user_id=${encodeURIComponent(getExternal())}&after=${lastMessageId}`);for(const m of rows){lastMessageId=Math.max(lastMessageId,Number(m.id)||0);addStoredMessage(m);}}catch(e:any){/* hội thoại đã bị xoá → quên mã cũ, tin nhắn kế tiếp sẽ tạo hội thoại mới */if(e?.status===404){conversation='';lastMessageId=0;save();}}}
setInterval(()=>void pollMessages(),2500);setTimeout(()=>void pollMessages(),300);
async function apiCall(path:string,body?:any){const r=await fetch(api+path,{method:body?'POST':'GET',headers:{'content-type':'application/json','X-HostIA-Key':key},body:body?JSON.stringify(body):undefined});const j=await r.json();if(!r.ok)throw Object.assign(new Error(j.error||'Có lỗi xảy ra'),{status:r.status});return j;}
async function restore(){} // (bản F&B: đơn/đặt bàn hiện ngay trong đoạn chat, không cần khôi phục trạng thái giữ phòng)
// Gợi ý 1 chạm dưới lời chào; ẩn sau khi khách nhắn tin đầu tiên
const QUICK=['Xem thực đơn','Đặt món giao tận nơi','Đặt bàn'];let quick:HTMLElement|null=null;
function greet(){if(state==='greeting'){add('Dạ em chào anh/chị! Em có thể giúp xem thực đơn, đặt món mang về / giao tận nơi hoặc đặt bàn ạ.');quick=el('div','quick');for(const t of QUICK){const b=el('button','',t) as HTMLButtonElement;b.type='button';b.addEventListener('click',()=>void send(t));quick.append(b);}scroll.append(quick);state='asking';void restore();}}
if(inline)greet();else{q('.launcher').addEventListener('click',()=>{panel.classList.toggle('open');if(panel.classList.contains('open')){greet();input.focus();}});q('.close').addEventListener('click',()=>panel.classList.remove('open'));}
let sending=false;let sendReadyAt=0;let cooldownTimer:any=null;
function startSendCooldown(){sendReadyAt=Date.now()+4000;if(cooldownTimer)clearInterval(cooldownTimer);cooldownTimer=setTimeout(()=>{cooldownTimer=null;sendBtn.disabled=false;},4000);}
async function send(message:string){if(!message||sending||Date.now()<sendReadyAt)return;sending=true;sendBtn.disabled=true;quick?.remove();quick=null;add(message,'user');
 // "đang trả lời…" trong lúc chờ AI
 const typing=el('div','msg typing');typing.setAttribute('aria-label','Nhân viên đang trả lời');typing.append(el('i',''),el('i',''),el('i',''));scroll.append(typing);scroll.scrollTop=scroll.scrollHeight;
 try{const out=await apiCall('/chat/message',{property_id:'',conversation_id:conversation||undefined,external_user_id:getExternal(),message});conversation=out.conversation_id;save();lastMessageId=Math.max(lastMessageId,Number(out.inbound_message?.id)||0,Number(out.ai_reply?.id)||0);typing.remove();/* chưa có câu trả lời (vd. nhân viên đang tiếp quản): API trả lại chính tin của khách → không hiện lại; câu trả lời đến sau sẽ được pollMessages tải về */if(out.ai_reply&&out.message?.role==='ai')add(out.message.content);/* DISPLAY_ROOM_CARDS: không chèn thẻ phòng / form điền vào chat — AI đã liệt kê phòng trong câu trả lời; khách đồng ý đặt thì AI hỏi thông tin bằng lời */if(out.action?.type==='ORDER')showOrder(out.action.data);if(out.action?.type==='BOOKING')showBooking(out.action.data);if(out.action?.type==='HANDOFF'){state='handoff';add('Yêu cầu đã được chuyển đến nhân viên.','');}}catch(e:any){typing.remove();add(e.message);}finally{sending=false;startSendCooldown();}}
q('.foot').addEventListener('submit',ev=>{ev.preventDefault();const message=input.value.trim();if(!message||sending)return;input.value='';input.focus();void send(message);});
function getExternal(){try{let id=localStorage.getItem('hostia_external');if(!id){id=crypto.randomUUID();localStorage.setItem('hostia_external',id);}return id;}catch{return 'guest-'+Date.now();}}
const vnd=(n:any)=>Number(n||0).toLocaleString('vi-VN')+' ₫';
// Biên nhận đơn / đặt bàn trong chat (chỉ để xem, không phải form điền)
function showOrder(o:any){setStep(2);const c=el('div','confirmed');c.append(el('h3','',`✓ Đã lên đơn ${o.code}`));for(const it of o.items||[])c.append(el('p','',`${it.qty} × ${it.name} — ${vnd(it.price*it.qty)}`));if(Number(o.delivery_fee))c.append(el('p','muted',`Phí giao hàng ${vnd(o.delivery_fee)}`));c.append(el('b','',`Tổng ${vnd(o.total)}`));if(o.fulfillment==='delivery'&&o.address)c.append(el('p','muted',`Giao tới ${o.address}`));scroll.append(c);scroll.scrollTop=scroll.scrollHeight;}
function showBooking(bk:any){setStep(4);const c=el('div','confirmed'),t=new Date(bk.booked_at).toLocaleString('vi-VN',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});c.append(el('h3','',`✓ Đã giữ bàn ${bk.code}`),el('p','',`${t} · ${bk.party_size} người${bk.table_code?` · bàn ${bk.table_code}`:''}`));scroll.append(c);scroll.scrollTop=scroll.scrollHeight;}
