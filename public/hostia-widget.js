(() => {
  const root = document.getElementById('hostia-chat');
  if (!root) return;

  const apiKey = root.dataset.apiKey || window.__HOSTIA_KEY__ || '';
  const headers = () => ({ 'content-type': 'application/json', 'x-hostia-key': apiKey });

  function getExternalId() {
    try {
      const existing = localStorage.getItem('hostia.web.uid');
      if (existing) return existing;
      const fresh = 'web-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2));
      localStorage.setItem('hostia.web.uid', fresh);
      return fresh;
    } catch {
      return 'web-' + Date.now();
    }
  }

  let externalUserId = getExternalId();
  let conversationId = null;
  let lastSeenOutId = 0;
  let propertyName = 'ChatOST';
  let propertyHours = '10:30 – 22:30';
  let zoneCount = 4;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function safeMediaUrl(u) {
    const s = String(u || '');
    if (/^data:image\/(png|jpeg|webp|gif);base64,/.test(s)) return s;
    try {
      const url = new URL(s, location.origin);
      if (url.origin === location.origin && url.pathname.startsWith('/media/')) return url.pathname + url.search;
    } catch {}
    return '';
  }

  function emitMeta() {
    window.dispatchEvent(new CustomEvent('chatost:meta', {
      detail: { propertyName, propertyHours, zoneCount },
    }));
  }

  root.innerHTML = '';
  root.className = 'hw-wrap';

  // Chat log
  const log = el('div', 'hw-log');
  log.setAttribute('role', 'log');
  log.setAttribute('aria-live', 'polite');

  // Bottom dock (exact layout of reference: scrollable suggestion row + rounded input & circular up-arrow send)
  const dock = el('div', 'hw-dock');
  const quick = el('div', 'hw-quick');
  const PROMPTS = [
    {
      icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
      text: 'Tối nay 19:00 còn bàn 4 người không?',
    },
    {
      icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/></svg>',
      text: 'Xem thực đơn & set menu hôm nay',
    },
    {
      icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16h18"/><path d="M5 16a7 7 0 0 1 14 0"/><path d="M12 6v3"/></svg>',
      text: 'Đặt phòng VIP tiệc sinh nhật 10 người',
    },
    {
      icon: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.6-6-11a6 6 0 1 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2"/></svg>',
      text: 'Địa chỉ & giờ mở cửa',
    },
  ];
  for (const item of PROMPTS) {
    const b = el('button', 'hw-qbtn');
    b.type = 'button';
    b.innerHTML = item.icon;
    b.append(document.createTextNode(item.text));
    b.addEventListener('click', () => sendMessage(item.text));
    quick.append(b);
  }

  // Always-visible message composer
  const form = el('form', 'hw-form');
  const input = el('input', 'hw-input');
  input.type = 'text';
  input.placeholder = 'VD: Tối thứ 7 19h bàn sân vườn 4 người, set menu gia đình…';
  input.setAttribute('aria-label', 'Tin nhắn đặt bàn');
  const sendBtn = el('button', 'hw-send');
  sendBtn.type = 'submit';
  sendBtn.setAttribute('aria-label', 'Gửi tin nhắn');
  sendBtn.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';
  form.append(input, sendBtn);
  dock.append(quick, form);

  root.append(log, dock);

  function buildBotAvatar() {
    const av = el('div', 'hw-bot-av');
    const img = el('img');
    img.src = '/assets/images/chatost_brand_emblem.jpg';
    img.alt = 'ChatOST';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => {
      av.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#f6efe2" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16h18"/><path d="M5 16a7 7 0 0 1 14 0"/><path d="M12 6v3"/></svg>';
    });
    av.append(img);
    return av;
  }

  function buildHeroCard(propName) {
    const hero = el('div', 'hw-hero');
    const img = el('img', 'hw-hero-img');
    img.src = '/assets/images/chatost_dining_banner.jpg';
    img.alt = 'Không gian nhà hàng ' + (propName || 'ChatOST');
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => { img.hidden = true; });
    const scrim = el('div', 'hw-hero-scrim');
    const copy = el('div', 'hw-hero-copy');
    copy.append(
      el('span', 'hw-hero-kicker', propName || 'ChatOST'),
      el('h3', 'hw-hero-title', 'Đặt bàn trực tuyến'),
      el('span', 'hw-hero-meta', `${propertyHours} · ${zoneCount} khu vực bàn · Giữ bàn nhanh qua trò chuyện`)
    );
    hero.append(img, scrim, copy);
    return hero;
  }

  function addMessage(role, content, action, attachments) {
    const row = el('div', 'hw-row ' + role);
    if (role !== 'guest') row.append(buildBotAvatar());
    const msg = el('div', 'hw-msg ' + role);
    if (content) {
      const p = el('div', 'hw-text', content);
      msg.append(p);
    }
    if (action?.type === 'DISPLAY_ROOM_CARDS' && Array.isArray(action.data) && action.data.length) {
      const cards = el('div', 'hw-cards');
      for (const r of action.data) {
        const card = el('div', 'hw-card');
        const avail = r.available_tables ?? r.available_rooms ?? 1;
        card.append(
          el('strong', null, r.name),
          el('span', 'hw-card-meta', `Tối đa ${r.max_adults} khách · Còn ${avail} bàn · Khấu trừ 100% hóa đơn`),
          el('span', 'hw-card-price', 'Gói giữ bàn: ' + Number(r.total_price || r.base_price).toLocaleString('vi-VN') + ' ₫')
        );
        const pick = el('button', 'hw-pick', 'Chọn khu vực này');
        pick.type = 'button';
        pick.addEventListener('click', () => sendMessage('Mình chọn ' + r.name));
        card.append(pick);
        cards.append(card);
      }
      msg.append(cards);
    }
    const atts = Array.isArray(attachments) ? attachments : [];
    for (const a of atts) {
      if (a?.type === 'payment' && a.qr_data_url) {
        const qrSrc = safeMediaUrl(a.qr_data_url);
        if (!qrSrc) continue;
        const pay = el('div', 'hw-pay');
        const img = el('img');
        img.src = qrSrc;
        img.alt = 'Mã QR đặt cọc giữ bàn';
        pay.append(img, el('div', 'hw-pay-amt', Number(a.amount || 0).toLocaleString('vi-VN') + ' ₫'));
        if (a.description) pay.append(el('div', 'hw-pay-ref', 'Nội dung CK: ' + a.description));
        msg.append(pay);
      } else if ((a?.type === 'image' || /^image\//.test(a?.mime || '')) && a?.url) {
        const imgSrc = safeMediaUrl(a.url);
        if (!imgSrc) continue;
        const img = el('img', 'hw-img');
        img.src = imgSrc;
        img.alt = a.name || 'Ảnh';
        msg.append(img);
      }
    }
    row.append(msg);
    log.append(row);
    log.scrollTop = log.scrollHeight;
  }

  function welcome(propName) {
    log.textContent = '';
    log.append(buildHeroCard(propName));
    addMessage(
      'ai',
      `Chào bạn! Bạn muốn đặt bàn mấy người, khung giờ nào hay xem thực đơn set menu hôm nay? Cứ nhắn tự nhiên, ${propName || 'ChatOST'} kiểm tra bàn trống & giữ bàn ngay nhé!`
    );
  }

  async function initConfig() {
    try {
      const res = await fetch('/api/v1/widget/config', { headers: headers() });
      if (!res.ok) throw new Error('config failed');
      const cfg = await res.json();
      if (Array.isArray(cfg.room_types) && cfg.room_types.length) {
        zoneCount = cfg.room_types.length;
      }
      if (cfg.property?.name) {
        propertyName = cfg.property.name;
        const open = String(cfg.property.check_in_time || '10:30').slice(0, 5);
        const close = String(cfg.property.check_out_time || '22:30').slice(0, 5);
        propertyHours = `${open} – ${close}`;
      }
      emitMeta();
      welcome(propertyName);
    } catch {
      emitMeta();
      welcome(propertyName);
    }
  }

  async function sendMessage(raw) {
    const text = String(raw || '').trim();
    if (!text) return;
    addMessage('guest', text);
    input.value = '';
    sendBtn.disabled = true;
    try {
      const res = await fetch('/api/v1/chat/message', {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ message: text, external_user_id: externalUserId, guest_name: 'Thực khách Web' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        addMessage('ai', data.error || 'Không gửi được tin nhắn, vui lòng thử lại nhé.');
        return;
      }
      if (data.conversation_id) conversationId = data.conversation_id;
      if (data.ai_reply) {
        lastSeenOutId = Math.max(lastSeenOutId, Number(data.ai_reply.id) || 0);
        addMessage('ai', data.ai_reply.content, data.action, data.ai_reply.attachments);
      } else if (data.message?.role === 'ai' && data.message?.content) {
        addMessage('ai', data.message.content, data.action);
      }
    } catch {
      addMessage('ai', 'Xin lỗi, kết nối tạm thời gián đoạn. Anh/chị vui lòng thử lại nhé.');
    } finally {
      sendBtn.disabled = false;
      input.focus();
    }
  }

  async function pollOutbound() {
    if (!conversationId || !apiKey) return;
    try {
      const res = await fetch(
        `/api/v1/chat/messages?conversation_id=${encodeURIComponent(conversationId)}&external_user_id=${encodeURIComponent(externalUserId)}&after=${lastSeenOutId}`,
        { headers: headers() }
      );
      if (!res.ok) return;
      const items = await res.json();
      for (const m of items) {
        lastSeenOutId = Math.max(lastSeenOutId, Number(m.id) || 0);
        const roomAtt = (Array.isArray(m.attachments) ? m.attachments : []).find((a) => a?.type === 'room_cards');
        const act = roomAtt ? { type: 'DISPLAY_ROOM_CARDS', data: roomAtt.data } : null;
        addMessage(m.role === 'staff' ? 'staff' : 'ai', m.content, act, m.attachments);
      }
    } catch {}
  }

  function resetSession() {
    externalUserId = 'web-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2));
    try {
      localStorage.setItem('hostia.web.uid', externalUserId);
    } catch {}
    conversationId = null;
    lastSeenOutId = 0;
    welcome(propertyName);
    input.focus();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(input.value);
  });

  window.addEventListener('chatost:reset-guest', resetSession);

  setInterval(pollOutbound, 2000);
  initConfig();
})();
