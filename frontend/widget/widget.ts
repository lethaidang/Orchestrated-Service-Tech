// Khung chat cho KHÁCH đặt trên web quán. Build: npm run build:widget → frontend/public/widget.js.
// Gắn vào trang: <script src="/widget.js" data-key="…"></script>. Chữ của khách hiển thị bằng textContent.
import { recordVoice, type VoiceSession } from '../src/features/composer/recordVoice';
import { formatDuration } from '../src/shared/lib/format';

const script = document.currentScript as HTMLScriptElement | null;
const key = script?.dataset.key || '';
// Gắn trên website khác: gọi API và tải ảnh từ máy chủ ChatOS (nơi lấy widget.js), không phải từ website đó.
const base = script?.src ? new URL(script.src).origin : '';
const api = base + '/api/v1';
const absMedia = (url: string) => (url.startsWith('/media/') ? base + url : url);
const mode = script?.dataset.mode || 'floating';
const target = script?.dataset.target ? document.querySelector(script.dataset.target) : null;
const inline = mode === 'inline' && !!target;
// data-fill="1": inline panel fills its container's height (used inside the ChatOS pane) so the composer is always on screen.
const fill = inline && script?.dataset.fill === '1';
const host = document.createElement('div');
host.className = (inline ? 'hostia-inline' : 'hostia-floating') + (fill ? ' fill' : '');
(inline ? target! : document.body).append(host);
const shadow = host.attachShadow({ mode: 'open' });
// Bảng màu chung với frontend/index.html + frontend/chatos/css/01-ds-mau-va-khung.css: xanh đậm thương hiệu, nền trắng – xám nhạt, viền mảnh.
const colors = `:host{display:block;width:100%;--night:#102868;--primary:#2454b4;--primary-2:#306cd8;--primary-hover:#1848a8;--tint:#e9f0fb;--background:#f5f6f8;--surface:#fff;--border:#e1e5ea;--text:#15233a;--muted:#4a586b;--accent:#2454b4;--success:#0b6b38;--success-bg:#e6f6ed;--warning:#8a4b06;--warning-bg:#fff4e0;--danger:#a12a2a;--danger-bg:#fdeeec;font:14px/1.5 "Be Vietnam Pro",system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--text)}
*{box-sizing:border-box}button,input{font:inherit}
button{cursor:pointer;border:0;border-radius:10px;padding:10px 14px;background:var(--accent);color:#ffffff;font-weight:600;transition:background .15s,opacity .15s}
button:hover:not(:disabled){background:var(--primary-hover)}button:disabled{opacity:.55;cursor:progress}
:focus-visible{outline:2px solid var(--primary-2);outline-offset:2px}
.launcher{position:fixed;right:24px;bottom:24px;width:60px;height:60px;border-radius:50%;background:var(--primary);color:#fff;font-size:25px;box-shadow:0 8px 25px #0003;z-index:2147483647}.launcher:hover:not(:disabled){background:var(--primary-hover)}
.panel{position:fixed;right:24px;bottom:96px;width:380px;height:560px;background:var(--background);border:1px solid var(--border);border-radius:16px;box-shadow:0 18px 60px #0003;display:none;overflow:hidden;z-index:2147483647}
.panel.open{display:flex;flex-direction:column}
.panel.inline{position:relative;inset:auto;width:min(760px,100%);height:620px;max-width:100%;margin:0 auto;display:flex;flex-direction:column;border-radius:16px;z-index:auto;box-shadow:0 14px 36px #123d4514}
.head{display:flex;align-items:center;gap:10px;padding:13px 18px;background:var(--night);border-bottom:2px solid #ffd060;color:#fff;font-weight:700}
.head small{display:block;color:#cfe6f7;font-size:12px;font-weight:500}
.head .close{margin-left:auto;width:32px;height:32px;padding:0;border-radius:8px;background:transparent;color:#dceefa;font-size:16px;line-height:1}
.head .close:hover{background:#ffffff1f}
.dot{flex:none;width:9px;height:9px;border-radius:50%;background:#3ca83c;box-shadow:0 0 0 3px #3ca83c40}
.scroll{flex:1;min-height:0;overflow:auto;padding:16px}
.scroll::-webkit-scrollbar{width:6px}
.scroll::-webkit-scrollbar-thumb{border-radius:99px;background:#0f2a3029}
.msg{margin:0 0 10px;padding:10px 13px;border:1px solid var(--border);border-radius:14px;border-top-left-radius:4px;background:var(--surface);max-width:88%;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 1px 2px #0f2a300d;animation:msgIn .18s ease-out both}
@keyframes msgIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
.user{margin-left:auto;border-color:#c9d7ee;border-radius:14px;border-top-right-radius:4px;background:var(--tint)}
.retry{display:inline-block;margin:8px 0 0 8px;padding:5px 9px;border:1px solid var(--border);background:var(--surface);color:var(--primary);font-size:12px}.typing{display:flex;gap:4px;width:max-content;padding:13px 15px}
.typing i{width:7px;height:7px;border-radius:50%;background:#9fb4c8;animation:blink 1.2s infinite both}.typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}
@keyframes blink{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
.quick{display:flex;flex-wrap:wrap;gap:7px;margin:-2px 0 12px}
.quick button{padding:7px 12px;border:1px solid var(--border);border-radius:99px;background:var(--surface);color:var(--primary-2);font-size:13px}
.quick button:hover:not(:disabled){background:var(--tint)}
.payment,.confirmed{min-width:0;overflow-wrap:anywhere;margin-bottom:10px;padding:14px;border:1px solid var(--border);border-radius:14px;background:var(--surface);box-shadow:0 1px 3px #0f2a300f}
.payment{display:grid;gap:6px;justify-items:start}.payment b{font-size:15px}.payment p{margin:0}
.payment img:not(.attachment){padding:8px;border:1px solid var(--border);border-radius:12px;background:#fff}
.confirmed{border-color:#bfe6d0;background:var(--success-bg)}.confirmed h3{margin:0 0 4px;color:var(--success);font-size:16px}.confirmed p{margin:4px 0 0}
.ticket{overflow:hidden;max-width:300px;margin-bottom:12px;padding-bottom:10px;border:1px solid #ffd9a0;border-radius:16px;background:#fffaf0;box-shadow:0 6px 16px #7a3d0024}
.ticket-top{display:grid;justify-items:center;gap:6px;margin-bottom:10px;padding:14px 12px 16px;border-bottom:2px dashed #ffd9a0;background:#17694a;color:#fff}
.ticket-top i{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:#fff;color:#1a7a38;font-style:normal;font-weight:800}
.ticket-top span{padding:3px 14px;border-radius:99px;background:#ffd166;color:#4a2400;font-weight:800;letter-spacing:.06em}
.ticket p{display:flex;justify-content:space-between;gap:12px;margin:0;padding:4px 14px;font-size:13px}.ticket p span{flex:none;color:#7a4a14}.ticket p b{min-width:0;overflow-wrap:anywhere;text-align:right}
.attachment{display:block;max-width:100%;height:auto;margin-top:8px;border-radius:10px}.attachment.payment-card{width:min(220px,100%);aspect-ratio:560/640;object-fit:contain}.attachment.qr-fallback{width:150px;height:150px}
.attachment-audio{display:block;width:240px;max-width:100%;height:40px;margin-top:6px}
.attachment-link{display:block;color:var(--primary-2);overflow-wrap:anywhere}
.payment img{max-width:100%;height:auto}
.muted{color:var(--muted);font-size:12px}
.foot{display:flex;padding:11px 12px;border-top:1px solid var(--border);gap:8px;background:var(--surface)}
.foot input{min-width:0;flex:1;border:1px solid var(--border);border-radius:10px;padding:10px 12px;background:var(--background);color:var(--text)}
@media(pointer:coarse){.foot input{font-size:16px}}.foot input:focus{outline:0;border-color:var(--primary-2);background:#fff;box-shadow:0 0 0 3px #306cd829}
.count{margin-bottom:10px;padding:9px 12px;border:1px solid #f3d19c;border-radius:10px;background:var(--warning-bg);color:var(--warning);font-weight:700}
@media(max-width:480px){.panel{inset:0;width:100vw;height:100dvh;border-radius:0}.panel.inline{inset:auto;width:100%;height:80vh;min-height:460px;border-radius:12px}.launcher{right:16px;bottom:16px}}
@media(prefers-reduced-motion:reduce){.typing i,.msg{animation:none}}
.msg{position:relative}.msg.reacted{margin-bottom:20px}
.rx{position:absolute;right:8px;bottom:-14px;display:flex;gap:2px;padding:0 5px;border:1px solid var(--border);border-radius:99px;background:#fff;font-size:13px;line-height:22px;box-shadow:0 1px 3px #0f2a3026}.user .rx{right:auto;left:8px}
.rbtn{position:absolute;top:50%;right:-32px;width:26px;height:26px;padding:0;border:1px solid var(--border);border-radius:50%;background:#fff;color:var(--muted);font-size:15px;line-height:1;opacity:0;transform:translateY(-50%);transition:opacity .12s}.user .rbtn{right:auto;left:-32px}
.rbtn:hover:not(:disabled){background:var(--tint)}.msg:hover .rbtn,.rbtn:focus-visible,.rbtn.open{opacity:1}@media(hover:none){.rbtn{opacity:.75}}
.rbar{position:absolute;z-index:3;bottom:calc(100% + 4px);left:0;display:flex;gap:2px;padding:4px 6px;border:1px solid var(--border);border-radius:99px;background:#fff;box-shadow:0 6px 18px #0f2a3029}.user .rbar{left:auto;right:0}.rbar.down{top:calc(100% + 4px);bottom:auto}
.rbar button{width:34px;height:34px;padding:0;border-radius:50%;background:transparent;font-size:21px;line-height:1;transition:transform .12s}.rbar button:hover:not(:disabled){background:var(--tint);transform:scale(1.2)}.rbar button.on{background:var(--tint)}
:host(.fill){height:100%}.panel.inline.fill{width:100%;height:100%;min-height:0;margin:0;border:0;border-radius:0;box-shadow:none}.fill .scroll{overscroll-behavior:contain}
/* kiểu Messenger / Zalo: ảnh đại diện tròn của quán cạnh tin quán (chỉ ở tin cuối mỗi chuỗi), tin khách xanh bên phải, tin liền nhau xếp sát */
.hav{position:relative;flex:none;width:38px;height:38px;border-radius:50%;background:#fff url(/brand/chatos-icon.png) center/cover}.hav .dot{position:absolute;right:-1px;bottom:-1px;width:12px;height:12px;border:2px solid #102868;box-shadow:none}
.scroll .msg{width:fit-content;border:0;border-radius:18px;box-shadow:0 1px 2px #0f2a3014}
.scroll .msg:not(.user){margin-left:36px;background:#fff}
.scroll .msg:not(.user)::before{content:"";position:absolute;left:-36px;bottom:0;width:28px;height:28px;border-radius:50%;background:#fff url(/brand/chatos-icon.png) center/cover;box-shadow:0 1px 3px #0f2a3026}
.scroll .msg:not(.user):has(+ .msg:not(.user))::before{visibility:hidden}
.scroll .msg:not(.reacted):has(+ .msg:not(.user)):not(.user),.scroll .msg.user:not(.reacted):has(+ .msg.user){margin-bottom:3px}
.scroll .msg.user{background:var(--primary);color:#fff}.user .muted{color:#dbe6fb}.user .attachment-link{color:#fff;text-decoration:underline}
/* gửi ảnh, tin thoại: ảnh hiện nguyên, không có nền bong bóng bao quanh */
.scroll .msg.pic{padding:0;background:none;box-shadow:none}.msg.pic .attachment{width:auto;max-height:320px;margin:0;border-radius:16px}.msg.sending{opacity:.6}
.foot[hidden],.tray[hidden]{display:none}.foot .ic{flex:none;display:grid;place-items:center;width:42px;height:42px;padding:0;border:1px solid var(--border);background:var(--surface);color:var(--muted)}
.foot .ic:hover:not(:disabled){border-color:var(--primary-2);background:var(--tint);color:var(--primary)}.ic svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.tray{display:flex;gap:8px;overflow-x:auto;padding:10px 12px 2px;border-top:1px solid var(--border);background:var(--surface)}.tray+.foot,.tray+.foot+.foot{border-top:0}.tray[hidden]+.foot,.tray[hidden]+.foot+.foot{border-top:1px solid var(--border)}
.tray span{position:relative;flex:none}.tray img{display:block;width:64px;height:64px;border:1px solid var(--border);border-radius:10px;object-fit:cover}
.tray button{position:absolute;top:3px;right:3px;width:24px;height:24px;padding:0;border-radius:50%;background:var(--night);font-size:12px;line-height:1}
.rec{align-items:center}.rec .ic{border-color:var(--danger-bg);background:var(--danger-bg);color:var(--danger)}.rec time{flex:none;min-width:36px;font-variant-numeric:tabular-nums;font-weight:600}
.rec .level{flex:1;min-width:0;height:10px;border:1px solid var(--border);border-radius:99px;background:var(--background);overflow:hidden}.rec .level i{display:block;width:0;height:100%;background:var(--primary-2)}`;
// Nét vẽ cùng bộ với frontend/src/shared/ui/Icon.tsx
const icon = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const ICON_IMAGE = icon(
  'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3.5 17.5l4.8-4.8a1.5 1.5 0 0 1 2.1 0l6.8 6.8M14.5 16.5l1.8-1.8a1.5 1.5 0 0 1 2.1 0l2.4 2.4M15.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
);
const ICON_MIC = icon(
  'M12 3a3 3 0 0 1 3 3v5.5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6',
);
const ICON_TRASH = icon('M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10.3 11v5M13.7 11v5');
const IMAGE_TYPES = 'image/jpeg,image/png,image/webp,image/gif';
shadow.innerHTML = `<style>${colors}</style>${inline ? '' : `<button class="launcher" aria-label="Mở chat">✉</button>`}<section class="panel ${inline ? 'inline open' : ''}${fill ? ' fill' : ''}"><header class="head"><span class="hav" aria-hidden="true"><i class="dot"></i></span><div>ChatOS Bistro · Đặt món & đặt bàn<small>Thường trả lời ngay</small></div>${inline ? '' : `<button type="button" class="close" aria-label="Đóng chat">✕</button>`}</header><div class="scroll" aria-live="polite"></div><div class="tray" aria-label="Ảnh sẽ gửi" hidden></div><form class="foot"><button type="button" class="ic pick" title="Gửi ảnh" aria-label="Gửi ảnh">${ICON_IMAGE}</button><button type="button" class="ic mic" title="Ghi âm tin nhắn thoại" aria-label="Ghi âm tin nhắn thoại">${ICON_MIC}</button><input class="text" placeholder="Nhắn tin…" aria-label="Tin nhắn"><button>Gửi</button><input class="files" type="file" multiple hidden accept="${IMAGE_TYPES}"></form><div class="foot rec" role="group" aria-label="Đang ghi âm" hidden><button type="button" class="ic cancel" title="Huỷ ghi âm (Esc)" aria-label="Huỷ ghi âm">${ICON_TRASH}</button><time>0:00</time><div class="level" aria-hidden="true"><i></i></div><button type="button" class="done" aria-label="Gửi tin nhắn thoại">Gửi</button></div></section>`;
const q = (s: string) => shadow.querySelector(s)! as HTMLElement;
const panel = q('.panel'),
  scroll = q('.scroll'),
  input = q('.foot .text') as HTMLInputElement;
const conversationStorageKey = `hostia_conversation:${key}`;
const externalStorageKey = `hostia_external:${key}`;
const pendingStorageKey = `hostia_pending:${key}`;
let conversation = '',
  state = 'greeting',
  lastMessageId = 0,
  sendQueue: Promise<void> = Promise.resolve();
try {
  // Scope browser state to this property's public key. A page may embed multiple businesses' widgets.
  conversation = localStorage.getItem(conversationStorageKey) || '';
} catch {}
function save() {
  try {
    localStorage.setItem(conversationStorageKey, conversation);
  } catch {}
}
// Chỉ hiện đúng nội dung tin nhắn — không gắn thẻ ưu đãi / lịch trình tự chế (quy tắc chủ nhà: không giảm giá, không bịa).
function add(text: string, cls = '') {
  const n = el('div', 'msg ' + cls);
  richText(n, text.trim());
  scroll.append(n);
  scroll.scrollTop = scroll.scrollHeight;
  return n;
}
// AI hay viết **in đậm** kiểu markdown: hiện thành chữ đậm thay vì để lộ dấu ** (chỉ tạo text node / <b>, không dùng innerHTML)
function richText(n: HTMLElement, text: string) {
  text.split(/\*\*(.+?)\*\*/g).forEach((part, i) => {
    if (part) n.append(i % 2 ? el('b', '', part) : document.createTextNode(part));
  });
}
function el(tag: string, cls: string, text = '') {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = text;
  return n;
}
// Tiến trình đặt phòng: 1 Chọn phòng · 2 Giữ phòng · 3 Đặt cọc · 4 Xác nhận
function renderAttachment(parent: HTMLElement, a: any) {
  if (a?.type === 'payment' || a?.action === 'DISPLAY_PAYMENT') {
    const card = el('article', 'payment');
    card.append(el('b', '', 'Thanh toán đơn'));
    if (a.amount)
      card.append(el('p', '', `${Number(a.amount).toLocaleString('vi-VN')} ₫ · ${a.description || ''}`));
    if (a.image_url) {
      const link = el('a', 'attachment-link', 'Xem thẻ thanh toán') as HTMLAnchorElement;
      link.href = absMedia(a.image_url);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const im = document.createElement('img');
      im.src = absMedia(a.image_url);
      im.alt = 'Thẻ thanh toán';
      im.className = 'attachment payment-card';
      link.append(im);
      card.append(link);
    } else if (a.qr_data_url) {
      const im = document.createElement('img');
      im.src = a.qr_data_url;
      im.alt = 'Mã QR thanh toán';
      im.className = 'attachment qr-fallback';
      card.append(im);
    }
    parent.append(card);
    return;
  }
  const raw = String(a?.url || a?.image_url || '');
  if (!raw || (!raw.startsWith('/media/') && !/^https:\/\//i.test(raw))) return;
  const url = absMedia(raw);
  if (a?.type === 'audio' || String(a?.mime || '').startsWith('audio/')) {
    const au = document.createElement('audio');
    au.controls = true;
    au.preload = 'metadata';
    au.src = url;
    au.className = 'attachment-audio';
    parent.append(au);
    return;
  }
  const link = el('a', 'attachment-link', a.name || 'Mở tệp') as HTMLAnchorElement;
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  if (String(a.mime || '').startsWith('image/')) {
    const im = document.createElement('img');
    im.src = url;
    im.alt = a.name || 'Hình ảnh';
    im.className = 'attachment';
    link.textContent = '';
    link.append(im);
  }
  parent.append(link);
}
const shown = new Map<number, HTMLElement>();
const renderedActions = new Set<number>();
let changedAfter = new Date(0).toISOString(); // tin đã hiện + mốc thay đổi cuối, để cập nhật khi quán sửa / thu hồi
const data = new Map<number, any>(); // tin đã hiện, để vẽ lại khi một bên thả cảm xúc
function fillMessage(box: HTMLElement, message: any) {
  data.set(Number(message.id), message);
  box.replaceChildren();
  box.classList.remove('reacted');
  if (message.recalled_at) {
    box.append(el('i', 'muted', 'Tin nhắn đã được thu hồi'));
    return;
  }
  richText(box, String(message.content || ''));
  const files = message.attachments || [];
  for (const a of files) renderAttachment(box, a);
  box.classList.toggle(
    'pic',
    !message.content && files.length > 0 && files.every((a: any) => a.type === 'image'),
  );
  if (message.edited_at) box.append(el('div', 'muted', 'Đã chỉnh sửa'));
  addReactions(box, message);
}
// Thả cảm xúc như Messenger: ☺ cạnh tin → 6 cảm xúc. Góc dưới bong bóng: cảm xúc của khách và của quán.
const REACTIONS = ['❤️', '😆', '😮', '😢', '😠', '👍'];
function addReactions(box: HTMLElement, m: any) {
  if (!m.id) return;
  const mine = m.guest_reaction || null;
  if (mine || m.reaction) {
    box.classList.add('reacted');
    const rx = el('div', 'rx');
    if (m.reaction) rx.append(Object.assign(el('span', '', m.reaction), { title: 'Quán thả cảm xúc' }));
    if (mine) rx.append(Object.assign(el('span', '', mine), { title: 'Bạn thả cảm xúc' }));
    box.append(rx);
  }
  const btn = el('button', 'rbtn', '☺') as HTMLButtonElement;
  btn.type = 'button';
  btn.title = 'Thả cảm xúc';
  btn.setAttribute('aria-label', 'Thả cảm xúc');
  btn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const open = box.querySelector('.rbar');
    closeBars();
    if (open) return;
    const bar = el('div', 'rbar');
    for (const e of REACTIONS) {
      const b = el('button', e === mine ? 'on' : '', e) as HTMLButtonElement;
      b.type = 'button';
      b.setAttribute('aria-label', (e === mine ? 'Bỏ cảm xúc ' : 'Thả cảm xúc ') + e);
      b.addEventListener('click', (e2) => {
        e2.stopPropagation();
        closeBars();
        void react(box, m, e === mine ? null : e);
      });
      bar.append(b);
    }
    box.append(bar);
    btn.classList.add('open');
    // sát mép trên khung chat thì mở xuống dưới
    if (bar.getBoundingClientRect().top < scroll.getBoundingClientRect().top) bar.classList.add('down');
  });
  box.append(btn);
}
const KEYS = ['content', 'recalled_at', 'edited_at', 'reaction', 'guest_reaction', 'assistant_action'];
const changed = (a: any, b: any) =>
  !a ||
  KEYS.some((k) => (a[k] ?? null) !== (b[k] ?? null)) ||
  (a.attachments || []).length !== (b.attachments || []).length;
function closeBars() {
  for (const b of shadow.querySelectorAll('.rbar')) b.remove();
  for (const b of shadow.querySelectorAll('.rbtn.open')) b.classList.remove('open');
}
shadow.addEventListener('click', () => closeBars());
async function react(box: HTMLElement, m: any, emoji: string | null) {
  try {
    const r = await apiCall('/chat/messages/' + encodeURIComponent(m.id) + '/reaction', {
      conversation_id: conversation,
      external_user_id: getExternal(),
      emoji,
    });
    fillMessage(box, { ...(data.get(Number(m.id)) || m), ...r });
  } catch {
    /* lỗi mạng: giữ nguyên, khách bấm lại được */
  }
}
// Lúc chèn tin, ảnh chưa tải nên chưa có chiều cao: tải xong thì cuộn lại xuống tin mới nhất.
function followImages(box: HTMLElement) {
  for (const img of box.querySelectorAll('img'))
    img.addEventListener('load', () => (scroll.scrollTop = scroll.scrollHeight));
}
function addStoredMessage(message: any) {
  const box = el('div', 'msg ' + (message.role === 'guest' ? 'user' : ''));
  fillMessage(box, message);
  shown.set(Number(message.id), box);
  followImages(box);
  scroll.append(box);
  scroll.scrollTop = scroll.scrollHeight;
}
let historyLoaded = false; // lần hỏi đầu (mở / tải lại trang): lấy cả tin khách đã gửi để vẽ lại đoạn chat
async function pollMessages() {
  if (!conversation || !host.isConnected) return; // khung đã được thay (đổi chi nhánh): thôi hỏi tin
  try {
    const rows = await apiCall(
      `/chat/messages?conversation_id=${encodeURIComponent(conversation)}&external_user_id=${encodeURIComponent(getExternal())}&after=${lastMessageId}&changed_after=${encodeURIComponent(changedAfter)}${historyLoaded ? '' : '&history=1'}`,
      undefined,
      15000,
    );
    for (const m of rows) {
      if (m.changed_at && m.changed_at > changedAfter) changedAfter = m.changed_at;
      const old = shown.get(Number(m.id));
      if (old) {
        if (changed(data.get(Number(m.id)), m)) fillMessage(old, m); // không đổi thì không vẽ lại (giữ thanh cảm xúc đang mở)
      } else if (m.role !== 'guest' || !historyLoaded) addStoredMessage(m); // tin cũ của khách chưa hiện thì không chèn lại xuống cuối
      if (m.role !== 'guest') lastMessageId = Math.max(lastMessageId, Number(m.id));
      renderAssistantAction(m);
    }
    historyLoaded = true;
    pollFails = 0;
  } catch (e: any) {
    pollFails++;
    pollSkip = Math.min(2 ** pollFails - 1, 11); // lỗi liên tiếp → giãn dần, tối đa ~30 giây một lần
    /* hội thoại đã bị xoá → quên mã cũ, tin nhắn kế tiếp sẽ tạo hội thoại mới */ if (e?.status === 404) {
      conversation = '';
      lastMessageId = 0;
      save();
    }
  }
}
// Mỗi lần chỉ một yêu cầu hỏi tin; tab đang ẩn thì tạm nghỉ, mở lại thì hỏi ngay.
let pollBusy = false,
  pollFails = 0,
  pollSkip = 0;
function pollTick(force = false) {
  if (pollBusy || (!force && document.hidden)) return;
  if (!force && pollSkip > 0) {
    pollSkip--;
    return;
  }
  pollBusy = true;
  void pollMessages().finally(() => (pollBusy = false));
}
setInterval(() => pollTick(), 2500);
setTimeout(() => pollTick(true), 300);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) pollTick(true);
});
// Bộ màu quán (chủ quán chọn ở Cài đặt quán). Lỗi mạng thì giữ màu mặc định.
const SHOP_THEMES: Record<string, Record<string, string>> = {
  cam: {
    '--night': '#431407',
    '--primary': '#c2410c',
    '--primary-2': '#ea580c',
    '--primary-hover': '#9a3412',
    '--accent': '#c2410c',
    '--tint': '#fff1e6',
  },
  la: {
    '--night': '#14361a',
    '--primary': '#2f7d2a',
    '--primary-2': '#3c9a35',
    '--primary-hover': '#23621f',
    '--accent': '#2f7d2a',
    '--tint': '#eaf6e8',
  },
  ngoc: {
    '--night': '#083b38',
    '--primary': '#0f766e',
    '--primary-2': '#14918a',
    '--primary-hover': '#0b5c56',
    '--accent': '#0f766e',
    '--tint': '#e3f4f2',
  },
};
apiCall('/widget/config')
  .then((config: any) => {
    for (const [name, value] of Object.entries(SHOP_THEMES[config?.property?.theme] || {}))
      host.style.setProperty(name, value as string);
  })
  .catch(() => {});
async function apiCall(path: string, body?: any, timeoutMs?: number) {
  const isFile = body instanceof Blob;
  const r = await fetch(api + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': isFile ? body.type : 'application/json', 'X-HostIA-Key': key },
    body: isFile ? body : body ? JSON.stringify(body) : undefined,
    signal:
      timeoutMs && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined,
  });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error || 'Có lỗi xảy ra'), { status: r.status });
  return j;
}
type PendingWidgetMessage = { id: string; message: string; createdAt: number };
const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
function readPending(): PendingWidgetMessage[] {
  try {
    const raw = localStorage.getItem(pendingStorageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed
      .filter(
        (item: any) =>
          item &&
          typeof item.id === 'string' &&
          /^[A-Za-z0-9._:-]{8,160}$/.test(item.id) &&
          typeof item.message === 'string' &&
          item.message.length > 0 &&
          item.message.length <= 4000 &&
          Number.isFinite(Number(item.createdAt)) &&
          now - Number(item.createdAt) >= 0 &&
          now - Number(item.createdAt) < PENDING_TTL_MS,
      )
      .slice(-20);
  } catch {
    return [];
  }
}
function writePending(items: PendingWidgetMessage[]) {
  try {
    if (!items.length) localStorage.removeItem(pendingStorageKey);
    else localStorage.setItem(pendingStorageKey, JSON.stringify(items.slice(-20)));
  } catch {
    /* private browsing / storage quota: in-memory retry still works */
  }
}
function rememberPending(item: PendingWidgetMessage) {
  const items = readPending().filter((x) => x.id !== item.id);
  items.push(item);
  writePending(items);
}
function forgetPending(id: string) {
  writePending(readPending().filter((x) => x.id !== id));
}
function queueSend(message: string, externalMessageId: string, mine?: HTMLElement, file?: OutgoingFile) {
  sendQueue = sendQueue.then(
    () => sendOne(message, externalMessageId, mine, file),
    () => sendOne(message, externalMessageId, mine, file),
  );
}
async function restore() {
  // A page reload may happen after the server committed a message but before its HTTP ACK
  // reached the browser. Replay with the original key so the server returns the same row.
  for (const item of readPending()) {
    const mine = add(item.message, 'user');
    queueSend(item.message, item.id, mine);
  }
}
// Gợi ý 1 chạm dưới lời chào; ẩn sau khi khách nhắn tin đầu tiên
const QUICK = ['Xem thực đơn', 'Đặt món giao tận nơi', 'Đặt bàn'];
let quick: HTMLElement | null = null;
function greet() {
  if (state === 'greeting') {
    add('Dạ quán chào mình ạ. Mình cần xem thực đơn, đặt món hay giữ bàn thì nhắn em nha.');
    quick = el('div', 'quick');
    for (const t of QUICK) {
      const b = el('button', '', t) as HTMLButtonElement;
      b.type = 'button';
      b.addEventListener('click', () => void send(t));
      quick.append(b);
    }
    scroll.append(quick);
    state = 'asking';
    void restore();
  }
}
if (inline) greet();
else {
  q('.launcher').addEventListener('click', () => {
    panel.classList.toggle('open');
    voice?.cancel();
    if (panel.classList.contains('open')) {
      greet();
      input.focus();
    }
  });
  q('.close').addEventListener('click', () => {
    panel.classList.remove('open');
    voice?.cancel(); // đóng khung chat thì tắt micro
  });
}
async function sendOne(message: string, externalMessageId: string, mine?: HTMLElement, file?: OutgoingFile) {
  const typing = el('div', 'msg typing');
  typing.setAttribute('aria-label', 'Nhân viên đang trả lời');
  typing.append(el('i', ''), el('i', ''), el('i', ''));
  // AI không xem được ảnh (nhân viên trả lời), nên gửi ảnh thì không hiện "đang trả lời"
  if (file?.type !== 'image') scroll.append(typing);
  scroll.scrollTop = scroll.scrollHeight;
  mine?.classList.toggle('sending', !!file);
  try {
    const payload = {
      property_id: '',
      conversation_id: conversation || undefined,
      external_user_id: getExternal(),
      external_message_id: externalMessageId,
      message,
    };
    let out: any;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        out = file
          ? await apiCall(
              '/chat/attachment?' +
                new URLSearchParams({
                  external_user_id: getExternal(),
                  external_message_id: externalMessageId,
                  filename: file.name,
                }),
              file.blob,
            )
          : await apiCall('/chat/message', payload);
        break;
      } catch (error: any) {
        const retryable = !error?.status || [500, 502, 503, 504].includes(Number(error.status));
        if (!retryable || attempt === 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
      }
    }
    if (!conversation) historyLoaded = true; // cuộc chat vừa tạo: tải lịch sử sẽ vẽ trùng tin đang gửi dở
    conversation = out.conversation_id;
    save();
    forgetPending(externalMessageId);
    const own = out.inbound_message;
    if (mine && own?.id) {
      shown.set(Number(own.id), mine);
      fillMessage(mine, { ...own, role: 'guest' });
      followImages(mine);
    }
    if (file) URL.revokeObjectURL(file.url);
    typing.remove();
    /* mốc lastMessageId chỉ do poll dời, để không nhảy qua tin nhân viên gửi sát lúc AI trả lời */ /* Poll có thể đã hiện câu trả lời trong lúc request chưa xong, nên chỉ thêm nếu chưa có trong map. */ const reply =
      out.ai_reply || (out.message?.role === 'ai' ? out.message : null);
    if (reply && !shown.has(Number(reply.id))) addStoredMessage(reply);
    // thẻ đơn / bàn của câu trả lời này chỉ vẽ một lần (poll cũng có thể vẽ từ assistant_action)
    const actionShown = reply?.id ? renderedActions.has(Number(reply.id)) : false;
    if (reply?.id) renderedActions.add(Number(reply.id));
    /* DISPLAY_ROOM_CARDS: không chèn thẻ phòng / form điền vào chat — AI đã liệt kê phòng trong câu trả lời; khách đồng ý đặt thì AI hỏi thông tin bằng lời */ if (
      !actionShown &&
      out.action?.type === 'ORDER'
    )
      showOrder(out.action.data);
    if (!actionShown && out.action?.type === 'BOOKING') showBooking(out.action.data);
    if (!actionShown && out.action?.type === 'HANDOFF') {
      state = 'handoff';
      add('Yêu cầu đã được chuyển đến nhân viên.', '');
    }
  } catch (e: any) {
    typing.remove();
    const terminalClientError = [400, 401, 403, 404, 413, 415, 422].includes(Number(e?.status));
    if (terminalClientError) forgetPending(externalMessageId);
    add((e.status && e.message) || 'Không gửi được tin nhắn.'); // không có mã lỗi = mất mạng, lời báo của trình duyệt là tiếng Anh
    if (mine && !terminalClientError) {
      const retry = el('button', 'retry', 'Gửi lại');
      (retry as HTMLButtonElement).type = 'button';
      retry.addEventListener(
        'click',
        () => {
          retry.remove();
          if (!file) rememberPending({ id: externalMessageId, message, createdAt: Date.now() });
          queueSend(message, externalMessageId, mine, file);
        },
        { once: true },
      );
      mine.append(retry);
    }
  } finally {
    mine?.classList.remove('sending');
  }
}
const newMessageId = () =>
  typeof crypto?.randomUUID === 'function'
    ? crypto.randomUUID()
    : `widget-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
function addMine(message: string) {
  quick?.remove();
  quick = null;
  const mine = add(message, 'user');
  const typing = scroll.querySelector('.typing');
  if (typing) scroll.append(typing);
  return mine;
}
function send(message: string) {
  if (!message) return;
  const mine = addMine(message);
  const externalMessageId = newMessageId();
  rememberPending({ id: externalMessageId, message, createdAt: Date.now() });
  queueSend(message, externalMessageId, mine);
}
// Ảnh và tin thoại: hiện ngay bản trên máy khách, gửi xong thì thay bằng bản quán đã nhận.
type OutgoingFile = { type: 'image' | 'audio'; blob: Blob; name: string; url: string };
function sendFile(file: OutgoingFile) {
  const mine = addMine('');
  if (file.type === 'image') {
    mine.classList.add('pic');
    const img = el('img', 'attachment') as HTMLImageElement;
    img.alt = file.name;
    img.src = file.url;
    mine.append(img);
    followImages(mine);
  } else {
    const audio = el('audio', 'attachment-audio') as HTMLAudioElement;
    audio.controls = true;
    audio.src = file.url;
    mine.append(audio);
  }
  queueSend('', newMessageId(), mine, file);
}
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGES = 10;
const tray = q('.tray');
const fileInput = q('.files') as HTMLInputElement;
let images: OutgoingFile[] = [];
function drawTray() {
  tray.hidden = !images.length;
  tray.replaceChildren(
    ...images.map((image) => {
      const item = el('span', '');
      const img = el('img', '') as HTMLImageElement;
      img.src = image.url;
      img.alt = image.name;
      const remove = el('button', '', '✕') as HTMLButtonElement;
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Bỏ ảnh ' + image.name);
      remove.addEventListener('click', () => {
        URL.revokeObjectURL(image.url);
        images = images.filter((other) => other !== image);
        drawTray();
      });
      item.append(img, remove);
      return item;
    }),
  );
}
q('.pick').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  for (const file of fileInput.files || []) {
    if (!IMAGE_TYPES.split(',').includes(file.type))
      add(`Dạ “${file.name}” không phải ảnh JPG, PNG, WEBP hay GIF nên em chưa gửi được ạ.`);
    else if (file.size > MAX_IMAGE_BYTES) add(`Dạ ảnh “${file.name}” nặng hơn 10 MB nên em chưa gửi được ạ.`);
    else if (images.length >= MAX_IMAGES) {
      add(`Dạ mỗi lần gửi tối đa ${MAX_IMAGES} ảnh, mình gửi tiếp ở lượt sau giúp em nha.`);
      break;
    } else images.push({ type: 'image', blob: file, name: file.name, url: URL.createObjectURL(file) });
  }
  fileInput.value = ''; // để chọn lại đúng ảnh vừa bỏ
  drawTray();
});
// Ghi âm: thanh ghi âm thay chỗ ô nhập, chữ đang gõ dở vẫn giữ nguyên.
let voice: VoiceSession | null = null;
const recorder = q('.rec');
const done = q('.done') as HTMLButtonElement;
q('.mic').hidden = !(window.MediaRecorder && navigator.mediaDevices);
function showRecorder(on: boolean) {
  recorder.hidden = !on;
  q('form.foot').hidden = on;
}
q('.mic').addEventListener('click', () => {
  if (voice) return;
  const time = q('.rec time');
  const level = q('.rec .level i');
  time.textContent = '0:00';
  level.style.width = '0';
  done.disabled = true; // chờ khách cho phép dùng micro
  showRecorder(true);
  q('.cancel').focus();
  voice = recordVoice({
    onReady: () => {
      done.disabled = false;
      done.focus();
    },
    onLevel: (loudness, ms) => {
      time.textContent = formatDuration(ms / 1000);
      level.style.width = `${Math.round(loudness * 100)}%`;
    },
    onRecorded: ({ blob, seconds, wasInterrupted }) => {
      if (wasInterrupted) return void add('Dạ micro bị ngắt giữa chừng, mình ghi lại giúp em nha.');
      const format = blob.type.split(';')[0].split('/')[1];
      const name = `tin-nhan-thoai-${seconds}s.${format === 'mp4' ? 'm4a' : format}`;
      sendFile({ type: 'audio', blob, name, url: URL.createObjectURL(blob) });
    },
    onError: (message) => void add(message),
    onEnd: () => {
      voice = null;
      showRecorder(false);
      q('.mic').focus(); // không đưa về ô nhập: điện thoại sẽ bật bàn phím lên
    },
  });
});
done.addEventListener('click', () => voice?.finish());
q('.cancel').addEventListener('click', () => voice?.cancel());
recorder.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') voice?.cancel();
});
q('.foot').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const message = input.value.trim();
  for (const image of images) sendFile(image);
  images = [];
  drawTray();
  if (!message) return;
  input.value = '';
  input.focus();
  send(message);
});
let fallbackExternalId = '';
function getExternal() {
  try {
    let id = localStorage.getItem(externalStorageKey);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(externalStorageKey, id);
    }
    return id;
  } catch {
    if (!fallbackExternalId)
      fallbackExternalId =
        'guest-' +
        (typeof crypto?.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
    return fallbackExternalId;
  }
}
const vnd = (n: any) => Number(n || 0).toLocaleString('vi-VN') + ' ₫';
// Biên nhận đơn / đặt bàn trong chat (chỉ để xem, không phải form điền)
function showOrder(o: any) {
  const c = el('div', 'confirmed');
  c.append(el('h3', '', `✓ Đã lên đơn ${o.code}`));
  for (const it of o.items || []) c.append(el('p', '', `${it.qty} × ${it.name} — ${vnd(it.price * it.qty)}`));
  if (Number(o.delivery_fee)) c.append(el('p', 'muted', `Phí giao hàng ${vnd(o.delivery_fee)}`));
  c.append(el('b', '', `Tổng ${vnd(o.total)}`));
  if (o.fulfillment === 'delivery' && o.address) c.append(el('p', 'muted', `Giao tới ${o.address}`));
  scroll.append(c);
  scroll.scrollTop = scroll.scrollHeight;
}
function showBooking(bk: any) {
  const c = el('div', 'ticket'),
    top = el('div', 'ticket-top'),
    at = (o: any) => new Date(bk.booked_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', ...o });
  top.append(el('i', '', '✓'), el('b', '', 'Đặt bàn thành công'), el('span', '', bk.code));
  c.append(top);
  for (const [k, v] of [
    ['🕒 Giờ đến', at({ hour: '2-digit', minute: '2-digit' })],
    ['📅 Ngày', at({ weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })],
    ['👥 Số người', bk.party_size + ' người'],
    ['🪑 Bàn', [bk.table_code, bk.area].filter(Boolean).join(' · ')],
    ['👤 Khách', bk.guest_name],
    ['📞 Điện thoại', bk.guest_phone],
  ])
    if (v) {
      const r = el('p', '');
      r.append(el('span', '', k), el('b', '', v));
      c.append(r);
    }
  scroll.append(c);
  scroll.scrollTop = scroll.scrollHeight;
}

function renderAssistantAction(message: any) {
  const id = Number(message?.id);
  const action = message?.assistant_action;
  if (!id || !action || renderedActions.has(id)) return;
  renderedActions.add(id);
  if (action.type === 'ORDER' && action.data) showOrder(action.data);
  else if (action.type === 'BOOKING' && action.data) showBooking(action.data);
  else if (action.type === 'HANDOFF') {
    state = 'handoff';
    add('Yêu cầu đã được chuyển đến nhân viên.', '');
  }
}
