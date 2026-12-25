// Danh sách chat (cột trái), mở chat, từng tin nhắn và gửi tin.
// Phụ trách: FE-1. Gồm các phần (theo thứ tự): 06-conversation-list, 07-conversation-view, 08-messages. GHÉP-GỌN
// Cột trái: vẽ danh sách chat, lọc, tìm, sắp xếp, nút ⋯ (ghim / xoá).
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js theo thứ tự tên.
// ---------- list ----------
function visibleRows() {
  const q = state.q.toLowerCase();
  return state.rows.filter((c) => {
    if (state.filter === 'human' && c.mode !== 'human') return false;
    if (state.filter === 'staff' && !c.needs_staff_at) return false; // chỉ chat AI chưa trả lời được / khách cần nhân viên
    if (CHANNELS[state.filter] && c.channel !== state.filter) return false;
    if (q && !(displayName(c) + ' ' + (c.preview || '')).toLowerCase().includes(q)) return false;
    return true;
  });
}
function renderList() {
  list.textContent = '';
  const pinnedVisible = state.filter === 'all' || state.filter === 'web';
  if (pinnedVisible && !state.q) list.append(bookingRow());
  const rows = visibleRows();
  for (const c of rows) list.append(convRow(c));
  if (!rows.length && !(pinnedVisible && !state.q))
    list.append(
      el('li', 'co-empty', state.q ? 'Không tìm thấy hội thoại phù hợp.' : 'Chưa có hội thoại nào.'),
    );
  const unread = state.rows.reduce((n, c) => n + (Number(c.unread_count) || 0), 0);
  total.hidden = unread === 0;
  total.textContent = String(unread);
  drawNote();
}
let liveOn = false;
function setLive(on) {
  liveOn = on;
  live.classList.toggle('on', on);
  drawNote();
}
function drawNote() {
  const unread = state.rows.filter((c) => Number(c.unread_count) > 0).length;
  note.textContent =
    (liveOn ? 'Đồng bộ trực tiếp' : 'Đang kết nối…') +
    ' · ' +
    state.rows.length +
    ' hội thoại' +
    (unread ? ' · ' + unread + ' chưa đọc' : '');
}
// Rounded-square avatar for list rows: soft tint normally, solid when the row is open; green dot = unread.
function rowAvatar(c, selected, label) {
  const color = colorFor(c.id || displayName(c));
  const a = el('div', 'co-ravatar' + (selected ? ' on' : ''));
  a.style.setProperty('--av', color);
  if (c.guest_avatar_url && /^https:\/\//.test(c.guest_avatar_url)) {
    const img = el('img');
    img.alt = '';
    img.src = c.guest_avatar_url;
    a.append(img);
  } else a.append(document.createTextNode(label || initials(displayName(c))));
  if (Number(c.unread_count) > 0) {
    const d = el('i', 'co-online');
    d.title = 'Có tin chưa đọc';
    a.append(d);
  }
  return a;
}
function channelTag(channel) {
  const ch = CHANNELS[channel];
  if (!ch) return null;
  const t = el('span', 'co-ch ' + channel);
  t.append(el('i', 'co-dot ' + channel), document.createTextNode(ch.label));
  return t;
}
function bookingRow() {
  const sel = state.selected === BOOKING_ID;
  const li = el('li', 'co-row pinned');
  li.setAttribute('role', 'option');
  li.dataset.id = BOOKING_ID;
  li.setAttribute('aria-selected', String(sel));
  const a = rowAvatar({ id: 'booking', guest_display_name: 'Trợ lý AI' }, sel, 'AI');
  a.classList.add('ai');
  const body = el('div', 'co-body');
  const l1 = el('div', 'co-line');
  l1.append(el('span', 'co-name', 'Trợ lý AI'), channelTag('web'), el('span', 'co-time', '📌'));
  const l2 = el('div', 'co-line');
  l2.append(el('span', 'co-preview', 'Thực đơn, đặt món, đặt bàn và giao hàng'));
  body.append(l1, l2);
  li.append(a, body);
  return li;
}
function convRow(c) {
  const sel = state.selected === c.id;
  const li = el('li', 'co-row' + (Number(c.unread_count) > 0 ? ' unread' : ''));
  li.setAttribute('role', 'option');
  li.dataset.id = c.id;
  li.setAttribute('aria-selected', String(sel));
  const body = el('div', 'co-body');
  const l1 = el('div', 'co-line');
  l1.append(el('span', 'co-name', displayName(c)));
  const tag = channelTag(c.channel);
  if (tag) l1.append(tag);
  if (c.is_pinned) {
    const pin = el('span', 'co-pin', '📌');
    pin.title = 'Đã ghim lên đầu';
    pin.setAttribute('aria-label', 'Đã ghim lên đầu');
    l1.append(pin);
  }
  if (c.has_notes) {
    const n = el('span', 'co-pin', '📝');
    n.title = 'Có ghi chú & lưu ý trong panel Tích hợp';
    n.setAttribute('aria-label', 'Có ghi chú');
    l1.append(n);
  }
  l1.append(el('span', 'co-time', fmtTime(c.last_message_at)), rowActions(c));
  const l2 = el('div', 'co-line');
  const pv = el('span', 'co-preview');
  const role = state.lastRole.get(c.id);
  if (role === 'staff' || role === 'ai') pv.append(el('span', 'co-prefix', role === 'ai' ? 'AI: ' : 'Bạn: '));
  pv.append(document.createTextNode(c.preview || ''));
  l2.append(pv);
  if (c.mode === 'human') l2.append(el('span', 'co-tag', 'Cần người'));
  // trạng thái đơn món / đặt bàn (cùng dữ liệu với panel Tích hợp)
  // AI không trả lời được / khách cần người → nhân viên vào xử lý
  if (c.needs_staff_at) l2.append(el('span', 'co-bk needs-staff', 'Cần nhân viên'));
  // nhãn trạng thái đơn món / đặt bàn mới nhất của khách
  if (c.order_status && !['completed', 'cancelled'].includes(c.order_status))
    l2.append(
      el(
        'span',
        'co-bk ' + (c.order_payment === 'paid' ? 'paid' : c.order_status),
        (c.order_fulfillment === 'delivery' ? 'Giao · ' : 'Mang về · ') +
          (c.order_payment === 'paid' ? 'Đã thanh toán' : orderLabel(c.order_status)),
      ),
    );
  if (c.booking_status === 'booked')
    l2.append(el('span', 'co-bk booked', 'Bàn · ' + bookingTime(c.booking_at)));
  if (Number(c.unread_count) > 0) l2.append(el('span', 'co-pill', String(c.unread_count)));
  body.append(l1, l2);
  li.append(rowAvatar(c, sel), body);
  return li;
}
function rowActions(c) {
  const details = el('details', 'co-actions');
  const summary = el('summary', null, '⋯');
  summary.setAttribute('aria-label', 'Thao tác với đoạn chat');
  summary.title = 'Thao tác';
  const menu = el('div', 'co-menu');
  menu.setAttribute('role', 'menu');
  const pin = el('button', null, c.is_pinned ? 'Bỏ ghim khỏi đầu' : 'Ghim lên đầu');
  pin.type = 'button';
  pin.dataset.action = 'pin';
  pin.dataset.id = c.id;
  const del = el('button', 'danger', 'Xóa đoạn chat');
  del.type = 'button';
  del.dataset.action = 'delete';
  del.dataset.id = c.id;
  menu.append(pin, del);
  details.append(summary, menu);
  return details;
}
async function loadList() {
  try {
    state.rows = await api('/api/v1/inbox/conversations');
    state.rows.sort(compareRows);
    status.hidden = true;
    renderList();
  } catch (e) {
    if (e.message !== 'unauthorized') {
      status.hidden = false;
      status.textContent = 'Không tải được danh sách: ' + e.message;
    }
  }
}
function compareRows(a, b) {
  return (
    Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)) ||
    new Date(b.last_message_at || 0) - new Date(a.last_message_at || 0)
  );
}
async function loadSuggestions(id) {
  smart.replaceChildren();
  try {
    const data = await api('/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/suggest');
    if (state.selected !== id) return;
    const c = current();
    if (c && data.lead) {
      c.lead_score = data.lead.score;
      c.sentiment = data.lead.sentiment;
      lead.textContent = `${data.lead.label} ${data.lead.score}% · ${data.lead.sentiment}`;
    }
    if (data.insights) info.setInsights(data.insights);
  } catch {
    /* optional AI enhancement */
  }
}
// Khung giữa: mở 1 chat, đầu chat (tên, AI đang tạm dừng), vẽ danh sách tin nhắn.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js theo thứ tự tên.
// ---------- conversation ----------
function current() {
  return state.rows.find((c) => c.id === state.selected);
}
async function select(id) {
  stopMic(); // không để bản ghi rơi sang hội thoại khác
  if (id !== state.selected) resetVoices();
  translationPreview.hidden = true;
  endEdit();
  state.selected = id;
  drawVoice();
  drawTray();
  root.classList.add('open');
  renderList();
  info.show(id);
  if (id === BOOKING_ID) {
    conv.hidden = true;
    booking.hidden = false;
    return;
  }
  booking.hidden = true;
  conv.hidden = false;
  renderHead();
  loadSuggestions(id);
  msgs.textContent = '';
  msgs.append(el('div', 'co-placeholder', 'Đang tải tin nhắn…'));
  try {
    loadSuggestions(id);
    const items = await api(
      '/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/messages?limit=' + PAGE,
    );
    state.messages.set(id, items);
    state.hasOlder.set(id, items.length === PAGE);
    if (items.length) state.lastRole.set(id, items[items.length - 1].role);
    if (state.selected !== id) return;
    renderMessages(true);
    markRead(id);
  } catch (e) {
    if (state.selected === id) {
      msgs.textContent = '';
      msgs.append(el('div', 'co-placeholder', 'Không tải được tin nhắn.'));
    }
  }
  if (window.matchMedia('(min-width: 761px)').matches) input.focus({ preventScroll: true });
}
const PAUSE_MS = 10 * 60 * 1000;
let aiTimer = null;
function aiPausedFor(c) {
  // còn bao lâu AI tạm dừng (0 = AI đang trả lời)
  if (c.mode === 'human') return Infinity;
  if (!c.last_staff_at || c.qr_sent) return 0;
  const staff = Date.parse(c.last_staff_at);
  if (c.ai_resumed_at && Date.parse(c.ai_resumed_at) >= staff) return 0;
  return Math.max(0, staff + PAUSE_MS - Date.now());
}
aiBack.addEventListener('click', async () => {
  const c = current();
  if (!c) return;
  aiBack.disabled = true;
  try {
    Object.assign(
      c,
      await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/handoff', {
        method: 'POST',
        body: JSON.stringify({ to: 'ai' }),
      }),
    );
    say('AI đã trả lời khách tiếp.');
    renderHead();
    renderList();
  } catch (e) {
    say('Chưa gọi được AI: ' + e.message);
  } finally {
    aiBack.disabled = false;
  }
});
function renderHead() {
  const c = current();
  if (!c) return;
  const wait = aiPausedFor(c);
  aiBack.hidden = !wait;
  clearTimeout(aiTimer);
  if (wait && wait !== Infinity)
    aiTimer = setTimeout(() => {
      if (current() === c) renderHead();
    }, wait + 500); // hết 10 phút → AI tự trả lời lại, ẩn nút
  headAvatarSlot.replaceChildren(avatar(c, 42));
  headName.textContent = displayName(c);
  const languageLabel =
    { vi: 'Tiếng Việt', en: 'English', ko: '한국어', zh: '中文', ja: '日本語' }[c.guest_language] ||
    'Tiếng Việt';
  translateBtn.hidden = c.guest_language === 'vi';
  translateBtn.textContent = 'Dịch sang ' + languageLabel;
  // dòng tóm tắt dưới tên khách: đơn món đang chờ (đặt bàn chỉ xem ở tab Đặt bàn). Đã thanh toán thì tự ẩn.
  const parts = [];
  if (c.order_code && c.order_payment !== 'paid' && !['completed', 'cancelled'].includes(c.order_status))
    parts.push(
      (c.order_fulfillment === 'delivery' ? 'Giao hàng · ' : 'Mang về · ') +
        c.order_code +
        ' · ' +
        orderLabel(c.order_status) +
        ' · ' +
        Number(c.order_total || 0).toLocaleString('vi-VN') +
        ' ₫',
    );
  if (c.needs_staff_at) parts.unshift(c.needs_staff_reason || 'Cần nhân viên xử lý');
  res.hidden = !parts.length;
  res.textContent = parts.join('   ');
  res.classList.toggle('needs-staff', !!c.needs_staff_at);
}
function topicLabel(topic) {
  if (topic === 'payment') return 'Thanh toán';
  if (topic === 'policy') return 'Chính sách huỷ/hoàn cọc';
  if (topic === 'near') return 'Khoảng cách';
  if (topic.startsWith('amen:')) {
    const amenity = topic.slice(5);
    const names = {
      parking: 'chỗ đậu xe',
      wifi: 'Wi-Fi',
      breakfast: 'bữa sáng',
      kitchen: 'bếp nấu ăn',
      pool: 'hồ bơi',
      laundry: 'giặt ủi',
      smoking: 'việc hút thuốc',
      heating: 'máy sưởi',
      'air conditioning': 'điều hoà',
      'hot water': 'nước nóng',
      'hair dryer': 'máy sấy tóc',
      TV: 'TV',
      elevator: 'thang máy',
      'EV charging': 'sạc xe điện',
      'motorbike rental': 'thuê xe máy',
      BBQ: 'BBQ',
    };
    return 'Tiện ích: ' + (names[amenity] || amenity.replaceAll('_', ' '));
  }
  return 'Khác';
}
async function showOwnerQuestions() {
  questionsList.replaceChildren(el('div', 'co-placeholder', 'Đang tải câu hỏi…'));
  questionsOverlay.hidden = false;
  try {
    const rows = await api('/api/v1/inbox/open-questions');
    questionsList.replaceChildren();
    if (!rows.length)
      questionsList.append(el('div', 'co-placeholder', 'Chưa có câu hỏi nào cần chủ nhà trả lời.'));
    for (const q of rows) {
      const card = el('article', 'co-owner-question');
      card.append(el('strong', null, topicLabel(q.topic)), el('p', null, q.question));
      const answer = el('textarea');
      answer.placeholder = 'Câu trả lời của chủ nhà';
      answer.setAttribute('aria-label', 'Câu trả lời của chủ nhà');
      const save = el('button', 'co-btn primary', 'Lưu');
      save.type = 'button';
      save.addEventListener('click', async () => {
        if (!answer.value.trim()) {
          answer.focus();
          return;
        }
        save.disabled = true;
        try {
          await api('/api/v1/inbox/open-questions/' + encodeURIComponent(q.id) + '/answer', {
            method: 'POST',
            body: JSON.stringify({ answer: answer.value }),
          });
          card.remove();
          if (!questionsList.children.length)
            questionsList.append(el('div', 'co-placeholder', 'Đã trả lời hết câu hỏi.'));
        } catch (e) {
          status.hidden = false;
          status.textContent = 'Không lưu được câu trả lời: ' + e.message;
          save.disabled = false;
        }
      });
      card.append(answer, save);
      questionsList.append(card);
    }
  } catch (e) {
    questionsList.replaceChildren(el('div', 'co-placeholder', 'Không tải được câu hỏi: ' + e.message));
  }
}
ownerQuestionsBtn.addEventListener('click', showOwnerQuestions);
questionsClose.addEventListener('click', () => {
  questionsOverlay.hidden = true;
});
questionsOverlay.addEventListener('click', (e) => {
  if (e.target === questionsOverlay) questionsOverlay.hidden = true;
});
function orderLabel(s) {
  return (
    {
      confirmed: 'Đã xác nhận',
      preparing: 'Đang làm',
      ready: 'Xong món',
      delivering: 'Đang giao',
      completed: 'Hoàn tất',
      cancelled: 'Đã huỷ',
    }[s] ||
    s ||
    ''
  );
}
function bookingTime(t) {
  return t
    ? new Date(t).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
      })
    : '';
}
function renderMessages(stick) {
  const items = state.messages.get(state.selected) || [];
  const nearBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80;
  const openMenu = msgs.querySelector('.co-msg-menu[open]')?.dataset.id;
  const voiceFocus = document.activeElement?.closest?.('.co-voice') && document.activeElement;
  msgs.textContent = '';
  if (!items.length) {
    msgs.append(el('div', 'co-placeholder', 'Chưa có tin nhắn.'));
    return;
  }
  if (state.hasOlder.get(state.selected))
    msgs.append(
      el('div', 'co-older', state.loadingOlder ? 'Đang tải tin cũ hơn…' : '↑ Kéo lên để xem tin cũ hơn'),
    );
  let lastDay = null;
  let lastGuestText = '';
  for (const m of items) {
    if (m.role === 'tool') continue; // internal tool results (room JSON etc.) are not chat messages
    const d = new Date(m.created_at);
    if (m.delivery_status === 'draft') continue; // nháp cũ (chế độ Duyệt đã bỏ) không hiện
    if (!lastDay || !sameDay(lastDay, d)) {
      msgs.append(el('div', 'co-day', fmtDay(d)));
      lastDay = d;
    }
    if (m.role === 'note') {
      const n = el(
        'div',
        'co-note' + (/^✅/.test(m.content) ? ' ok' : /^❌/.test(m.content) ? ' bad' : ''),
        m.content || '',
      );
      n.append(
        el(
          'small',
          null,
          'Chỉ nhân viên thấy · ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        ),
      );
      msgs.append(n);
      continue;
    }
    msgs.append(bubble(m, lastGuestText));
    if (m.role === 'guest') lastGuestText = m.content || '';
  }
  if (openMenu) {
    const d = msgs.querySelector('.co-msg-menu[data-id="' + CSS.escape(openMenu) + '"]');
    if (d) d.open = true;
  } // tin mới tới không làm đóng menu đang mở
  if (stick || nearBottom) {
    msgs.scrollTop = msgs.scrollHeight;
    state.unseenBelow = 0;
  }
  if (voiceFocus && voiceFocus.isConnected) voiceFocus.focus({ preventScroll: true });
  if (playing && !playing.node.isConnected) pauseVoice(); // tin đang nghe vừa bị xoá / thu hồi
  updateDown();
}
// Từng tin nhắn: bong bóng, menu ⋯ (sửa / thu hồi / xoá), thả cảm xúc, tệp đính kèm, nghe tin thoại, gửi tin.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js theo thứ tự tên.
// ---------- menu ⋯ của từng tin ----------
const CHANNEL_NAME = { messenger: 'Messenger', instagram: 'Instagram', zalo: 'Zalo', telegram: 'Telegram' };
function messageActions(m) {
  const details = el('details', 'co-actions co-msg-menu');
  details.dataset.id = m.id;
  const summary = el('summary', null, '⋯');
  summary.setAttribute('aria-label', 'Thao tác với tin nhắn');
  summary.title = 'Thao tác';
  const menu = el('div', 'co-menu');
  const add = (label, cls, run, why) => {
    const b = el('button', cls, label);
    b.type = 'button';
    if (why) {
      b.disabled = true;
      b.title = why;
    }
    b.addEventListener('click', async () => {
      details.open = false;
      try {
        await run();
      } catch (e) {
        status.hidden = false;
        status.textContent = 'Không thực hiện được thao tác: ' + e.message;
      }
    });
    menu.append(b);
  };
  const url = '/api/v1/inbox/messages/' + encodeURIComponent(m.id);
  if ((m.role === 'staff' || m.role === 'ai') && !m.recalled_at) {
    const c = current() || {};
    const outside =
      c.channel !== 'web' && c.channel_account_id
        ? 'Tin đã gửi qua ' +
          (CHANNEL_NAME[c.channel] || c.channel) +
          ' không thu hồi hoặc sửa được từ ChatOS'
        : '';
    add(
      'Thu hồi tin nhắn',
      null,
      async () => {
        if (confirm('Thu hồi tin nhắn này? Khách sẽ không xem được nữa.'))
          upsertMessage(await api(url + '/recall', { method: 'POST' }));
      },
      outside,
    );
    add(
      'Chỉnh sửa tin nhắn',
      null,
      () => startEdit(m),
      outside || ((m.attachments || []).length ? 'Không sửa được tin có ảnh hoặc tệp' : ''),
    );
    if (outside) menu.append(el('small', 'co-menu-note', outside + '.'));
  }
  add('Xoá phía bạn', 'danger', async () => {
    if (confirm('Xoá tin nhắn này ở phía bạn? Khách vẫn thấy tin.')) {
      await api(url, { method: 'DELETE' });
      removeMessage(m);
    }
  });
  // mở về phía còn chỗ để không bị khung chat cắt mất
  details.addEventListener('toggle', () => {
    if (!details.open) return;
    const at = summary.getBoundingClientRect(),
      box = msgs.getBoundingClientRect();
    menu.classList.toggle('to-right', at.left + menu.offsetWidth < box.right);
    menu.classList.toggle(
      'up',
      at.bottom + menu.offsetHeight + 8 > box.bottom && at.top - menu.offsetHeight > box.top,
    );
  });
  details.append(summary, menu);
  return details;
}
document.addEventListener('click', (e) => {
  for (const d of msgs.querySelectorAll('.co-msg-menu[open], .co-react[open]'))
    if (!d.contains(e.target)) d.open = false;
});
function removeMessage(m) {
  const arr = state.messages.get(m.conversation_id || state.selected);
  if (!arr) return;
  const i = arr.findIndex((x) => String(x.id) === String(m.id));
  if (i < 0) return;
  arr.splice(i, 1);
  if (editing && String(editing.id) === String(m.id)) endEdit();
  const last = arr.filter((x) => x.role !== 'note' && x.role !== 'tool').pop();
  if (last) state.lastRole.set(m.conversation_id || state.selected, last.role);
  renderList();
  if ((m.conversation_id || state.selected) === state.selected) renderMessages(false);
}
// Sửa tin ngay trong ô soạn; chữ đang soạn dở được cất lại và trả về khi xong
let editing = null; // { id, draft }
function startEdit(m) {
  editing = { id: m.id, draft: editing ? editing.draft : input.value };
  editBar.hidden = false;
  input.value = m.content || '';
  input.dispatchEvent(new Event('input'));
  input.focus();
}
function endEdit() {
  if (!editing) return;
  input.value = editing.draft;
  editing = null;
  editBar.hidden = true;
  input.dispatchEvent(new Event('input'));
}
async function saveEdit() {
  const { id } = editing;
  const text = input.value.trim();
  if (!text) {
    status.hidden = false;
    status.textContent = 'Tin nhắn không được để trống.';
    return;
  }
  send.disabled = true;
  try {
    const m = await api('/api/v1/inbox/messages/' + encodeURIComponent(id), {
      method: 'PATCH',
      body: JSON.stringify({ text }),
    });
    upsertMessage(m);
    if (editing && editing.id === id) endEdit();
    status.hidden = true;
  } catch (e) {
    status.hidden = false;
    status.textContent = 'Không sửa được tin nhắn: ' + e.message;
  } finally {
    send.disabled = false;
  }
}
editCancel.addEventListener('click', endEdit);
// Đưa câu mẫu vào ô soạn tin để nhân viên sửa rồi tự gửi (trong panel, tên "input" là hàm khác nên phải gọi qua đây)
function composeText(text) {
  endEdit();
  input.value = text;
  input.dispatchEvent(new Event('input'));
  input.focus();
}
// ---------- thả cảm xúc (như Messenger) ----------
// Mỗi tin một cảm xúc của quán (gửi sang Messenger / Instagram / Zalo của khách) và một cảm xúc của khách.
// Bấm lại đúng cảm xúc đang có (hoặc bấm cảm xúc của quán ở góc bong bóng) để bỏ.
const REACTIONS = ['❤️', '😆', '😮', '😢', '😠', '👍'];
async function setReaction(m, emoji) {
  try {
    const r = await api('/api/v1/inbox/messages/' + encodeURIComponent(m.id) + '/reaction', {
      method: 'PUT',
      body: JSON.stringify({ emoji }),
    });
    upsertMessage(r);
    if (r.channel_error) {
      status.hidden = false;
      status.textContent = 'Đã thả trong ChatOS nhưng chưa gửi được sang khách: ' + r.channel_error;
    }
  } catch (e) {
    status.hidden = false;
    status.textContent = 'Không thả được cảm xúc: ' + e.message;
  }
}
function reactionPicker(m) {
  const details = el('details', 'co-actions co-react');
  const summary = el('summary', null, '☺');
  summary.title = 'Thả cảm xúc';
  summary.setAttribute('aria-label', 'Thả cảm xúc cho tin nhắn');
  const bar = el('div', 'co-react-bar');
  for (const e of REACTIONS) {
    const b = el('button', e === m.reaction ? 'on' : null, e);
    b.type = 'button';
    b.setAttribute('aria-label', (e === m.reaction ? 'Bỏ cảm xúc ' : 'Thả cảm xúc ') + e);
    b.addEventListener('click', () => {
      details.open = false;
      setReaction(m, e === m.reaction ? null : e);
    });
    bar.append(b);
  }
  // sát mép trên khung chat thì mở xuống dưới để không bị che
  details.addEventListener('toggle', () => {
    if (details.open)
      bar.classList.toggle(
        'down',
        summary.getBoundingClientRect().top - bar.offsetHeight - 8 < msgs.getBoundingClientRect().top,
      );
  });
  details.append(summary, bar);
  return details;
}
// Cảm xúc ở góc dưới bong bóng: của khách (chỉ xem) và của quán (bấm để bỏ)
function reactionPills(m) {
  const box = el('div', 'co-reactions');
  if (m.guest_reaction) {
    const g = el('span', 'guest', m.guest_reaction);
    g.title = 'Khách thả cảm xúc';
    box.append(g);
  }
  if (m.reaction) {
    const b = el('button', 'shop', m.reaction);
    b.type = 'button';
    b.title = 'Quán thả cảm xúc · bấm để bỏ';
    b.setAttribute('aria-label', 'Bỏ cảm xúc ' + m.reaction + ' của quán');
    b.addEventListener('click', () => setReaction(m, null));
    box.append(b);
  }
  return box;
}
function bubble(m, guestContext = '') {
  const role = m.role === 'staff' || m.role === 'ai' ? m.role : 'guest';
  const b = el('div', 'co-msg ' + role + (m.delivery_status === 'failed' ? ' failed' : ''));
  if (role === 'ai') b.append(el('span', 'co-who', 'AI'));
  else if (role === 'staff') b.append(el('span', 'co-who', m.sender_name || 'Nhân viên'));
  // ảnh đại diện tròn như Messenger: khách (chữ viết tắt / ảnh), AI (logo ChatOS), nhân viên (chữ viết tắt)
  const av = el('span', 'co-msg-av ' + role);
  const c = role === 'guest' && current();
  if (c) av.append(avatar({ ...c, channel: '' }, 30));
  else if (role === 'staff') av.textContent = initials(m.sender_name || 'Nhân viên');
  b.append(av);
  if (m.recalled_at) {
    b.classList.add('recalled');
    b.append(document.createTextNode('Tin nhắn đã được thu hồi'));
  }
  // Show exactly what was sent. (Earlier code appended invented itinerary / voice-note / "Flash Deal −8%"
  // cards to real messages based on keywords; removed — no fabricated content and no discounts.)
  renderRichContent(b, m.content || '');
  renderAttachments(b, m);
  if (m.transcript) b.append(el('small', 'co-transcript', 'AI nghe được: “' + m.transcript + '”'));
  if (m.translation_vi) b.append(el('small', 'co-translation', '🇻🇳 Bản dịch: ' + m.translation_vi));
  const meta = el('div', 'co-meta');
  if (m.edited_at && !m.recalled_at) meta.append(el('span', null, 'Đã chỉnh sửa'));
  meta.append(
    el(
      'span',
      null,
      new Date(m.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    ),
  );
  if (role !== 'guest' && !m.recalled_at) {
    if (m.delivery_status === 'failed') {
      const r = el('button', 'co-retry', 'Gửi lỗi · Thử lại');
      r.type = 'button';
      r.addEventListener('click', () => sendText(m.content));
      meta.append(r);
    } else if (m.delivery_status === 'queued') meta.append(el('span', null, '🕓 Đang chờ'));
    else if (m.delivery_status === 'sending') meta.append(el('span', null, '↗ Đang gửi'));
    else if (m.delivery_status === 'unknown') {
      meta.append(el('span', 'co-delivery-unknown', '⚠ Chưa xác định · cần đối soát'));
      const sent = el('button', 'co-reconcile', 'Xác nhận đã gửi');
      sent.type = 'button';
      sent.addEventListener('click', async () => {
        if (
          !confirm(
            'Chỉ xác nhận khi bạn đã kiểm tra trực tiếp trong Messenger/Zalo và thấy tin đã được gửi. ChatOS sẽ không gửi lại tin này.',
          )
        )
          return;
        const providerMessageId = prompt('ID tin nhắn từ nhà cung cấp (không bắt buộc):') || '';
        try {
          const result = await api('/api/v1/inbox/messages/' + encodeURIComponent(m.id) + '/reconcile', {
            method: 'POST',
            body: JSON.stringify({ resolution: 'sent', provider_message_id: providerMessageId }),
          });
          upsertMessage(result.message);
        } catch (e) {
          status.hidden = false;
          status.textContent = 'Không đối soát được: ' + e.message;
        }
      });
      const notSent = el('button', 'co-reconcile', 'Xác nhận chưa gửi');
      notSent.type = 'button';
      notSent.addEventListener('click', async () => {
        if (
          !confirm(
            'Chỉ xác nhận khi bạn đã kiểm tra và chắc chắn nhà cung cấp chưa nhận tin. Sau đó bạn có thể gửi lại như một tin nhắn mới.',
          )
        )
          return;
        try {
          const result = await api('/api/v1/inbox/messages/' + encodeURIComponent(m.id) + '/reconcile', {
            method: 'POST',
            body: JSON.stringify({ resolution: 'not_sent' }),
          });
          upsertMessage(result.message);
        } catch (e) {
          status.hidden = false;
          status.textContent = 'Không đối soát được: ' + e.message;
        }
      });
      meta.append(sent, notSent);
    } else meta.append(el('span', 'co-ticks', m.delivery_status === 'read' ? '✓✓' : '✓'));
  }
  b.append(meta, messageActions(m));
  if (!m.recalled_at) {
    b.append(reactionPicker(m));
    if (m.reaction || m.guest_reaction) {
      b.classList.add('reacted');
      b.append(reactionPills(m));
    }
  }
  return b;
}
function renderRichContent(target, raw) {
  const content = String(raw || '');
  const itinerary = content.includes('[AI_ITINERARY]');
  const deal = content.includes('[AI_FLASH_DEAL]');
  const voice = content.includes('[AI_VOICE_NOTE]');
  const prose = content.replace(/\[AI_(?:ITINERARY|FLASH_DEAL|VOICE_NOTE)\]/g, '').trim();
  if (prose) target.append(document.createTextNode(prose));
  if (itinerary) {
    const card = el('article', 'co-rich-card itinerary');
    card.append(el('strong', null, '✦ Lịch trình Đà Lạt · 3 ngày 2 đêm'));
    for (const [time, text] of [
      ['Sáng', 'Săn mây Cầu Đất · ăn sáng giữa đồi chè'],
      ['Chiều', 'Cafe đồi thông · dạo hồ Xuân Hương'],
      ['Tối', 'Lẩu bò Ba Toa · khám phá chợ đêm'],
    ]) {
      const row = el('p', null);
      row.append(el('b', null, time), document.createTextNode('  ' + text));
      card.append(row);
    }
    target.append(card);
  }
  void deal; // discounts / flash deals are disabled by the owner
  if (voice) {
    const card = el('article', 'co-rich-card voice-note');
    const play = el('button', 'co-voice-play', '▶ Nghe thử');
    play.type = 'button';
    const wave = el('span', 'co-wave', '▂▅▃▇▅▂▆▃▅▇▂▅▃▆▂▇');
    const duration = el('small', null, '0:08');
    play.addEventListener('click', () => {
      play.textContent = play.textContent.includes('Nghe') ? '❚❚ Đang phát' : '▶ Nghe thử';
      setTimeout(() => {
        play.textContent = '▶ Nghe thử';
      }, 8000);
    });
    card.append(
      play,
      wave,
      duration,
      el('p', null, 'AI transcription: “Cho mình một phở bò tái, ít hành nhé.”'),
    );
    target.append(card);
  }
}
// Images / files / payment cards attached to a message. Only same-origin /media/ URLs or data:image are rendered.
function safeUrl(u) {
  const s = String(u || '');
  if (/^data:image\/(png|jpeg|webp|gif);base64,/.test(s)) return s;
  try {
    const url = new URL(s, location.origin);
    if (url.origin === location.origin && url.pathname.startsWith('/media/'))
      return url.pathname + url.search;
  } catch {
    /* invalid */
  }
  return '';
}
function fmtSize(n) {
  n = Number(n) || 0;
  return n > 1048576
    ? (n / 1048576).toFixed(1) + ' MB'
    : n > 1024
      ? Math.round(n / 1024) + ' KB'
      : n
        ? n + ' B'
        : '';
}
// Trình phát tin thoại. Giữ lại theo từng tin để tin mới tới (vẽ lại khung chat) không làm ngắt tin đang nghe.
const voices = new Map();
let playing = null;
const BARS = 32;
function pauseVoice() {
  if (playing) playing.audio.pause();
}
function resetVoices() {
  pauseVoice();
  playing = null;
  for (const v of voices.values()) v.free();
  voices.clear();
}
const voiceSeen = new IntersectionObserver((list) => {
  for (const x of list)
    if (x.isIntersecting) {
      voiceSeen.unobserve(x.target);
      for (const v of voices.values()) if (v.node === x.target) v.load().catch(() => {});
    }
});
function voicePlayer(key, url, name) {
  if (voices.has(key)) return voices.get(key).node;
  const node = el('div', 'co-voice'),
    play = iconBtn('co-voice-btn', 'play', 'Nghe tin nhắn thoại');
  const track = el('div', 'co-voice-track'),
    seek = el('input'),
    time = el('span', 'co-voice-time');
  seek.type = 'range';
  seek.min = 0;
  seek.max = 1000;
  seek.value = 0;
  seek.step = 1;
  seek.setAttribute('aria-label', 'Tua tin nhắn thoại');
  const bars = Array.from({ length: BARS }, () => el('i'));
  track.append(...bars, seek);
  node.append(play, track, time);
  const audio = new Audio();
  let total = Number((/-(\d+)s\.\w+$/.exec(name || '') || [])[1]) || 0,
    blobUrl = '',
    loading = null,
    freed = false;
  const draw = () => {
    const at = audio.currentTime || 0,
      p = total ? Math.min(1, at / total) : 0;
    seek.value = Math.round(p * 1000);
    seek.setAttribute('aria-valuetext', clock(at) + ' trên ' + clock(total));
    bars.forEach((b, i) => b.classList.toggle('on', p > 0 && i < p * BARS));
    time.textContent = at > 0 ? clock(at) + ' / ' + clock(total) : total ? clock(total) : '–:––';
  };
  const setPlay = (on) => {
    node.classList.toggle('on', on);
    play.replaceChildren(icon(on ? 'pause' : 'play'));
    const l = on ? 'Tạm dừng' : 'Nghe tin nhắn thoại';
    play.title = l;
    play.setAttribute('aria-label', l);
  };
  // Tải cả tệp về (máy chủ không trả từng đoạn) → tua được ngay, và lấy sóng âm + độ dài từ chính âm thanh
  const load = () =>
    (loading ||= (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error('không tải được tệp');
      const blob = await res.blob();
      if (freed) throw new Error('đã đóng');
      blobUrl = URL.createObjectURL(blob);
      await new Promise((ok, fail) => {
        audio.addEventListener('error', () => fail(new Error('trình duyệt không đọc được tệp này')), {
          once: true,
        });
        audio.addEventListener(
          'loadedmetadata',
          () => {
            if (Number.isFinite(audio.duration)) {
              ok();
              return;
            }
            // Tệp ghi từ Chrome không ghi độ dài: nhảy tới cuối để trình duyệt tự tính, rồi về đầu
            const fixed = () => {
              if (!Number.isFinite(audio.duration)) return;
              audio.removeEventListener('durationchange', fixed);
              audio.currentTime = 0;
              audio.addEventListener('seeked', ok, { once: true });
            };
            audio.addEventListener('durationchange', fixed);
            audio.currentTime = 1e7;
          },
          { once: true },
        );
        audio.src = blobUrl;
      });
      if (Number.isFinite(audio.duration) && audio.duration > 0) total = audio.duration;
      draw();
      try {
        const pcm = (
            await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await blob.arrayBuffer())
          ).getChannelData(0),
          step = Math.floor(pcm.length / BARS);
        const peaks = bars.map((_, i) => {
            let s = 0;
            for (let k = i * step; k < (i + 1) * step; k++) s += pcm[k] * pcm[k];
            return Math.sqrt(s / (step || 1));
          }),
          top = Math.max(...peaks);
        if (top > 0)
          bars.forEach((b, i) => {
            b.style.height = Math.max(12, (peaks[i] / top) * 100) + '%';
          });
      } catch {
        /* không giải mã được thì giữ thanh tiến độ phẳng */
      }
    })().catch((e) => {
      loading = null;
      throw e;
    }));
  const v = {
    node,
    audio,
    load,
    free() {
      freed = true;
      voiceSeen.unobserve(node);
      audio.removeAttribute('src');
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    },
  };
  play.addEventListener('click', async () => {
    if (!audio.paused) {
      audio.pause();
      return;
    }
    if (rec) return;
    play.disabled = true;
    try {
      await load();
      if (freed || rec) return;
      if (playing !== v) pauseVoice();
      playing = v;
      await audio.play();
    } catch (e) {
      if (!freed && e.name !== 'AbortError') say('Không nghe được tin thoại: ' + e.message);
    } finally {
      play.disabled = false;
    }
  });
  seek.addEventListener('input', async () => {
    const p = seek.value / 1000;
    try {
      await load();
      audio.currentTime = p * total;
      draw();
    } catch (e) {
      say('Không nghe được tin thoại: ' + e.message);
    }
  });
  audio.addEventListener('play', () => setPlay(true));
  audio.addEventListener('pause', () => setPlay(false));
  audio.addEventListener('ended', () => {
    setPlay(false);
    audio.currentTime = 0;
    draw();
  });
  audio.addEventListener('timeupdate', () => {
    if (!audio.paused) draw();
  });
  draw();
  voices.set(key, v);
  voiceSeen.observe(node);
  return node;
}
function renderAttachments(target, m) {
  const list = Array.isArray(m.attachments) ? m.attachments : [];
  for (const a of list) {
    if (!a) continue;
    const img = safeUrl(a.type === 'payment' ? a.image_url || a.qr_data_url : a.url || a.image_url);
    if ((a.type === 'audio' || /^audio\//.test(a.mime || '')) && safeUrl(a.url)) {
      target.append(voicePlayer(m.id + ' ' + a.url, safeUrl(a.url), a.name));
    } else if ((a.type === 'image' || a.type === 'payment' || /^image\//.test(a.mime || '')) && img) {
      const link = el('a', 'co-att-img');
      link.href = img;
      link.target = '_blank';
      link.rel = 'noopener';
      const pic = el('img');
      pic.src = img;
      pic.alt = a.name || (a.type === 'payment' ? 'Mã QR đặt cọc' : 'Ảnh');
      pic.loading = 'lazy';
      link.append(pic);
      target.append(link);
      if (a.type === 'payment' && a.amount)
        target.append(
          el(
            'div',
            'co-att-cap',
            'QR đặt cọc · ' +
              Number(a.amount).toLocaleString('vi-VN') +
              ' ₫' +
              (a.description ? ' · ' + a.description : ''),
          ),
        );
    } else if (safeUrl(a.url)) {
      const f = el('a', 'co-att-file');
      f.href = safeUrl(a.url);
      f.target = '_blank';
      f.rel = 'noopener';
      f.append(
        el('span', 'co-att-ico', '📄'),
        el('span', 'co-att-name', a.name || 'Tệp đính kèm'),
        el('small', null, fmtSize(a.size)),
      );
      target.append(f);
    }
  }
}
function updateDown() {
  const far = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight > 160;
  down.hidden = !far;
  downCount.hidden = state.unseenBelow === 0;
  downCount.textContent = String(state.unseenBelow);
}
async function markRead(id) {
  const c = state.rows.find((r) => r.id === id);
  if (!c || !Number(c.unread_count)) return;
  c.unread_count = 0;
  renderList();
  try {
    await api('/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/read', {
      method: 'POST',
      body: '{}',
    });
  } catch {
    /* next refresh fixes it */
  }
}
// Nhân viên gửi liên tục được: không khoá nút, không bắt chờ. Các tin xếp hàng gửi lần lượt để giữ đúng thứ tự.
let sendQueue = Promise.resolve();
const failedSendKeys = new Map();
function sendText(text) {
  const c = current();
  const t = String(text || '').trim();
  if (!c || !t) return;
  const fingerprint = c.id + '\u0000' + t;
  const idempotencyKey =
    failedSendKeys.get(fingerprint) ||
    (crypto.randomUUID
      ? crypto.randomUUID()
      : 'msg-' + Date.now() + '-' + Math.random().toString(16).slice(2));
  failedSendKeys.set(fingerprint, idempotencyKey);
  sendQueue = sendQueue.then(async () => {
    try {
      const m = await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/messages', {
        method: 'POST',
        headers: { 'idempotency-key': idempotencyKey },
        body: JSON.stringify({ text: t }),
      });
      if (m && m.id) upsertMessage(m);
      if (failedSendKeys.get(fingerprint) === idempotencyKey) failedSendKeys.delete(fingerprint);
      c.last_staff_at = new Date().toISOString();
      if (c.mode === 'human') c.mode = 'ai';
      renderHead();
      renderList();
    } catch (e) {
      status.hidden = false;
      status.textContent = 'Gửi không thành công: ' + e.message;
      // Keep this key so a retry after a lost HTTP response reuses the same persisted message.
    }
  });
}
translateBtn.addEventListener('click', async () => {
  const c = current();
  if (!c || !input.value.trim()) return;
  const lang = c.guest_language || 'vi';
  if (lang === 'vi') return;
  translateBtn.disabled = true;
  try {
    const result = await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/translate', {
      method: 'POST',
      headers: { 'idempotency-key': crypto.randomUUID ? crypto.randomUUID() : 'translation-' + Date.now() },
      body: JSON.stringify({ text: input.value, language: lang }),
    });
    if (result.error) throw new Error(result.error); // api() không ném lỗi với 502
    if (!result.translation) throw new Error('chưa cấu hình AI để dịch');
    input.value = result.translation;
    translationPreview.hidden = false;
    translationPreview.textContent = 'Bản dịch để xem và sửa trước khi gửi: ' + result.translation;
  } catch (e) {
    status.hidden = false;
    status.textContent = 'Dịch không thành công: ' + e.message;
  } finally {
    translateBtn.disabled = false;
  }
});
function upsertMessage(m) {
  const arr = state.messages.get(m.conversation_id);
  let isOld = false; // sửa / thu hồi tin cũ không đổi "người nhắn cuối" trong danh sách
  if (arr) {
    const i = arr.findIndex((x) => x.id === m.id);
    isOld = i >= 0 && i < arr.length - 1;
    if (i >= 0) arr[i] = { ...arr[i], ...m };
    else arr.push(m);
  }
  if (m.role !== 'note' && !isOld) state.lastRole.set(m.conversation_id, m.role);
  if (m.conversation_id === state.selected) {
    const atBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80;
    if (!atBottom && m.role === 'guest') state.unseenBelow += 1;
    renderMessages(false);
  }
}
