// Panel phải "Tích Hợp ChatOS" — Tab Đặt bàn: tìm bàn trống, giữ bàn, đổi trạng thái.
// File này là một phần của chatos.js: server ghép các file trong frontend/chatos/js/14-panel (bên trong hàm buildInfoPanel) theo thứ tự tên.
function drawBooking(d) {
  const b = d.booking;
  bookBox.replaceChildren();
  bookChip.textContent = b ? BOOK_ST[b.status] || b.status : 'Chưa đặt';
  bookChip.className =
    'co-chip-status ' +
    (!b
      ? 'none'
      : ['cancelled', 'no_show'].includes(b.status)
        ? 'void'
        : b.status === 'booked'
          ? 'sent'
          : 'accepted');
  if (b) {
    const at = (o) => new Date(b.booked_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', ...o });
    const ticket = el('article', 'co-ticket ' + b.status),
      top = el('div', 'co-ticket-top'),
      rows = el('div', 'co-ticket-rows');
    top.append(
      el('span', 'co-ticket-mark', '✓'),
      el('strong', null, b.status === 'booked' ? 'Đặt bàn thành công' : BOOK_ST[b.status] || b.status),
      el('span', 'co-ticket-code', b.code),
    );
    const info = [
      ['clock', 'Giờ đến', at({ hour: '2-digit', minute: '2-digit' })],
      ['calendar', 'Ngày', at({ weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })],
      ['users', 'Số người', b.party_size + ' người'],
      ['table', 'Bàn', [b.table_code, b.area].filter(Boolean).join(' · ')],
      ['user', 'Khách', b.guest_name],
      ['phone', 'Điện thoại', b.guest_phone],
    ];
    for (const [ico, k, v] of info)
      if (v) {
        const r = el('div', 'co-ticket-row');
        const key = el('span');
        key.append(icon(ico), k);
        r.append(key, el('strong', null, v));
        rows.append(r);
      }
    ticket.append(top, rows);
    bookBox.append(ticket);
    // huỷ bàn → khung "Đặt bàn" trở về form trống như ban đầu
    const setStatus = (b2, status, msg) =>
      b2.addEventListener(
        'click',
        () =>
          (status !== 'cancelled' || window.confirm('Khách huỷ đặt bàn ' + b.code + '?')) &&
          act(
            b2,
            async (id) => {
              const r = await api('/api/v1/inbox/bookings/' + b.id, {
                method: 'PATCH',
                body: JSON.stringify({ status }),
              });
              const dd = data(id);
              if (r.status === 'cancelled')
                Object.assign(dd, { booking: null, bDate: null, bTime: null, bSize: null, bFree: null });
              else dd.booking = r;
            },
            msg,
          ),
      );
    const fresh = btn('Đặt bàn khác');
    fresh.addEventListener('click', () => {
      d.booking = null;
      render();
    });
    const acts = el('div', 'co-box-actions co-ticket-acts');
    if (b.status === 'booked') {
      const arrived = btn('Khách đã đến', 'primary');
      setStatus(arrived, 'seated', 'Đã ghi nhận khách đến.');
      const cancel = btn('Khách huỷ', 'co-cancel');
      setStatus(cancel, 'cancelled', 'Đã huỷ đặt bàn.');
      acts.append(arrived, cancel);
    }
    acts.append(fresh);
    bookBox.append(acts);
    return;
  }
  const ymd = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(t);
  const today = ymd(new Date()),
    dayAfter = (n) => ymd(new Date(Date.parse(today + 'T12:00:00+07:00') + n * 864e5));
  const weekday = (v) =>
    new Date(v + 'T12:00:00+07:00').toLocaleDateString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      weekday: 'long',
    });
  const ddmm = (v) => v.slice(8, 10) + '/' + v.slice(5, 7);
  const date = input({ type: 'date', min: today, value: d.bDate && d.bDate >= today ? d.bDate : today });
  date.classList.add('co-book-other');
  const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const mins = (t, def) => {
    const [h, m] = String(t || def)
      .split(':')
      .map(Number);
    return h * 60 + (m || 0);
  };
  const nowVN = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
  // giờ nhận đặt: theo giờ mở cửa, mỗi 30 phút, hôm nay thì bỏ giờ đã qua
  const slots = [];
  for (
    let m = Math.ceil(mins(shopInfo.open_time, '07:00') / 30) * 30;
    m <= mins(shopInfo.close_time, '22:00');
    m += 30
  )
    if (date.value !== today || m > mins(nowVN)) slots.push(hm(m));
  const time = {
    value: slots.includes(d.bTime) ? d.bTime : slots.includes('19:00') ? '19:00' : slots[0] || '',
  };
  const people = Math.max(1, Math.min(50, Number(d.bSize) || 2));
  const size = { value: String(people) };
  const keep = () => {
    d.bDate = date.value;
    d.bTime = time.value;
    d.bSize = people;
    d.bFree = null;
  };
  const pick = (k, v) => {
    keep();
    d[k] = v;
    render();
  };
  const choice = (cls, on, onClick, ...kids) => {
    const b = el('button', cls + (on ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('aria-pressed', String(on));
    b.append(...kids);
    b.addEventListener('click', onClick);
    return b;
  };
  const section = (label, ...kids) => {
    const x = el('div', 'co-book-sec');
    x.append(el('span', 'co-book-label', label), ...kids);
    return x;
  };
  // thẻ đầu: xanh than như nền logo, chữ vàng ngọn lửa
  const card = el('div', 'co-book-form'),
    hero = el('div', 'co-book-hero'),
    heroTxt = el('div');
  heroTxt.append(el('strong', null, 'Giữ bàn cho khách'), el('span', null, 'Chọn ngày, giờ đến và số người'));
  hero.append(icon('calendar'), heroTxt);
  const body = el('div', 'co-book-body');
  // ngày: hôm nay · ngày mai · ngày kia · ngày khác (lịch)
  const days = el('div', 'co-book-days');
  for (const [n, name] of [
    [0, 'Hôm nay'],
    [1, 'Ngày mai'],
    [2, ''],
  ]) {
    const v = dayAfter(n);
    days.append(
      choice(
        'co-book-day',
        date.value === v,
        () => pick('bDate', v),
        el('b', null, name || weekday(v)),
        el('small', null, ddmm(v)),
      ),
    );
  }
  const other = el(
    'label',
    'co-book-day other' + ([0, 1, 2].some((n) => dayAfter(n) === date.value) ? '' : ' on'),
  );
  other.append(el('b', null, 'Khác'), date);
  days.append(other);
  date.addEventListener('change', () => pick('bDate', date.value));
  // giờ: lưới nút theo buổi
  const times = el('div', 'co-book-times');
  if (!slots.length)
    times.append(el('p', 'co-fnb-hint', 'Hôm nay đã hết giờ nhận đặt bàn, chọn ngày khác nhé.'));
  for (const [name, from, to] of [
    ['Sáng', 0, 660],
    ['Trưa', 660, 840],
    ['Chiều', 840, 1020],
    ['Tối', 1020, 1440],
  ]) {
    const list = slots.filter((x) => mins(x) >= from && mins(x) < to);
    if (!list.length) continue;
    const grid = el('div', 'co-book-slots');
    for (const x of list) grid.append(choice('co-book-slot', time.value === x, () => pick('bTime', x), x));
    const g = el('div', 'co-book-period');
    g.append(el('small', null, name), grid);
    times.append(g);
  }
  // số người: − n + và chọn nhanh
  const stepper = el('div', 'co-dish-qty co-book-people');
  const minus = btn('−');
  minus.setAttribute('aria-label', 'Bớt 1 người');
  minus.disabled = people <= 1;
  const plus = btn('+');
  plus.setAttribute('aria-label', 'Thêm 1 người');
  plus.disabled = people >= 50;
  minus.addEventListener('click', () => pick('bSize', people - 1));
  plus.addEventListener('click', () => pick('bSize', people + 1));
  const count = el('b');
  count.append(icon('users'), people + ' người');
  stepper.append(minus, count, plus);
  const quick = el('div', 'co-book-quick');
  for (const n of [2, 4, 6, 8, 10])
    quick.append(choice('co-book-slot', people === n, () => pick('bSize', n), String(n)));
  const peopleRow = el('div', 'co-book-people-row');
  peopleRow.append(stepper, quick);
  body.append(section('Ngày', days), section('Giờ đến', times), section('Số người', peopleRow));
  card.append(hero, body);
  bookBox.append(card);
  // tóm tắt + kiểm tra bàn trống
  const sum = el('div', 'co-book-sum');
  sum.append(
    icon('clock'),
    el(
      'span',
      null,
      weekday(date.value).replace(/^./, (c) => c.toUpperCase()) +
        ' ' +
        ddmm(date.value) +
        (time.value ? ' · ' + time.value : '') +
        ' · ' +
        people +
        ' người',
    ),
  );
  bookBox.append(sum);
  const check = btn('Kiểm tra bàn trống', 'primary co-book-check');
  check.disabled = !time.value;
  check.addEventListener('click', () =>
    act(check, async (id) => {
      keep();
      const q = new URLSearchParams({ date: date.value, time: time.value, party_size: size.value });
      data(id).bFree = await api('/api/v1/inbox/tables?' + q);
    }),
  );
  if (!d.bFree) return bookBox.append(check);
  const t = d.bFree.tables && d.bFree.tables[0];
  const res = el('div', 'co-book-result' + (t ? '' : ' bad'));
  if (!t) {
    res.append(
      el('strong', null, 'Khung giờ này đã hết bàn phù hợp'),
      el('span', null, 'Thử giờ khác hoặc ngày khác nhé.'),
    );
    return bookBox.append(res, check);
  }
  const head = el('div', 'co-book-result-head');
  head.append(
    el('strong', null, 'Còn ' + d.bFree.tables.length + ' bàn trống'),
    el('span', 'co-book-table', t.code),
  );
  res.append(head, el('span', null, 'Gợi ý ' + t.code + ' · ' + t.area + ' · ' + t.seats + ' chỗ'));
  const hold = btn('Giữ bàn ' + t.code, 'co-book-hold');
  hold.addEventListener('click', () =>
    act(
      hold,
      async (id) => {
        clearTimeout(saveTimer);
        await saveNow(id);
        const dd = data(id);
        dd.booking = await api(base(id) + '/bookings', {
          method: 'POST',
          body: JSON.stringify({
            date: date.value,
            time: time.value,
            party_size: Number(size.value),
            guest_name: dd.name,
            guest_phone: dd.phone,
          }),
        });
        dd.bFree = null;
      },
      'Đã giữ bàn.',
    ),
  );
  res.append(hold);
  bookBox.append(res);
}
