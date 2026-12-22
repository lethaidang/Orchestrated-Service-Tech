// Bản khách sạn cũ: đặt cọc phòng qua payOS (tạo link, nhận webhook, giả lập thanh toán). Quán ăn dùng payment-service (VietQR).
import { randomUUID } from 'node:crypto';
import { query, transaction } from '../db.js';
import QRCode from 'qrcode';
import crypto from 'node:crypto';
import { broadcast } from '../shared/events.js';
import { buildVietQrPayload, vietQrDataUrl } from '../svc/payment/index.js';

export async function verifyPayOS(body: any) {
  if (!process.env.PAYOS_CLIENT_ID || !process.env.PAYOS_API_KEY || !process.env.PAYOS_CHECKSUM_KEY)
    throw new Error('PayOS webhook is not configured');
  const { PayOS } = await import('@payos/node');
  const payos = new PayOS({
    clientId: process.env.PAYOS_CLIENT_ID,
    apiKey: process.env.PAYOS_API_KEY,
    checksumKey: process.env.PAYOS_CHECKSUM_KEY,
  });
  await payos.webhooks.verify(body);
}

export async function processWebhook(body: any, verify: (body: any) => Promise<unknown> = verifyPayOS) {
  const real = Boolean(
    process.env.PAYOS_CLIENT_ID || process.env.PAYOS_API_KEY || process.env.PAYOS_CHECKSUM_KEY,
  );
  if (real || verify !== verifyPayOS || process.env.NODE_ENV === 'production') await verify(body);
  if (body?.code !== '00' || body?.data?.code !== '00') {
    // Failed callbacks still use the same event ledger, after signature verification.
  }
  const event = String(body?.data?.reference || body?.data?.orderCode || body?.event_id || randomUUID());
  return transaction(async (run) => {
    const inserted = await run(
      `insert into public.webhook_events(provider,event_id,payload) values('payos',$1,$2) on conflict do nothing returning event_id`,
      [event, JSON.stringify(body)],
    );
    if (!inserted.rowCount) return { success: true, duplicate: true };
    const orderCode = Number(body?.data?.orderCode);
    if (!Number.isSafeInteger(orderCode) || orderCode <= 0) return { success: true, ignored: true };
    const payment = (
      await run<any>('select * from public.payments where order_code=$1 for update', [orderCode])
    ).rows[0];
    if (!payment) return { success: true, ignored: true };
    const successful =
      body?.code === '00' &&
      body?.data?.code === '00' &&
      Number(body?.data?.amount) === Number(payment.amount);
    if (!successful) {
      await run("update public.payments set status='failed' where id=$1 and status='pending'", [payment.id]);
      return { success: true, paid: false };
    }
    await run("update public.payments set status='paid',paid_at=now() where id=$1", [payment.id]);
    const reservation = (
      await run<any>('select * from public.reservations where id=$1 for update', [payment.reservation_id])
    ).rows[0];
    if (!reservation) return { success: true, paid: true };
    if (
      reservation.status === 'expired' ||
      (reservation.hold_expires_at && new Date(reservation.hold_expires_at) <= new Date())
    ) {
      await run("update public.reservations set status='payment_after_expiry' where id=$1", [reservation.id]);
      console.error('STAFF ALERT: payment arrived after hold expiry', reservation.code);
    } else if (reservation.status === 'pending_payment')
      await run("update public.reservations set status='confirmed' where id=$1", [reservation.id]);
    if (payment.kind === 'deposit') {
      const conversation = (
        await run<any>('select conversation_id from public.reservations where id=$1', [
          payment.reservation_id,
        ])
      ).rows[0];
      broadcast('deposit.paid', {
        conversation_id: conversation?.conversation_id,
        reservation_id: payment.reservation_id,
        amount: Number(payment.amount),
        paid: true,
      });
    }
    return { success: true, paid: true };
  });
}

export async function createDepositPayment(property: any, reservation: any, guestName: string, port = 3000) {
  const pct = Number(property.deposit_pct || 30),
    amount = depositAmount(Number(reservation.total), pct),
    description = depositReference(reservation.code, guestName),
    real = Boolean(
      process.env.PAYOS_CLIENT_ID && process.env.PAYOS_API_KEY && process.env.PAYOS_CHECKSUM_KEY,
    );
  if (real) {
    const orderCode = Number(
      (await query<any>("select nextval('public.payos_order_code_seq') code")).rows[0].code,
    );
    const { PayOS } = await import('@payos/node');
    const payos = new PayOS({
      clientId: process.env.PAYOS_CLIENT_ID!,
      apiKey: process.env.PAYOS_API_KEY!,
      checksumKey: process.env.PAYOS_CHECKSUM_KEY!,
    });
    const link = await payos.paymentRequests.create({
      orderCode,
      amount,
      description: description.slice(0, 25),
      returnUrl: process.env.PAYOS_RETURN_URL || 'http://localhost:3000',
      cancelUrl: process.env.PAYOS_CANCEL_URL || 'http://localhost:3000',
    });
    const qr = await QRCode.toDataURL(link.qrCode || link.checkoutUrl);
    const saved = await query<any>(
      "insert into public.payments(reservation_id,provider,provider_order_id,order_code,amount,status,checkout_url,kind) values($1,'payos',$2,$3,$4,'pending',$5,'deposit') returning id",
      [reservation.id, String(orderCode), orderCode, amount, link.checkoutUrl],
    );
    return {
      deposit_id: saved.rows[0].id,
      amount,
      deposit_pct: pct,
      mode: 'payos',
      qr_data_url: qr,
      checkout_url: link.checkoutUrl,
      description,
      guest_name: guestName,
      bank: { name: property.bank_name, account: property.bank_account, holder: property.bank_account_name },
      status: 'created',
    };
  }
  const orderCode = Number(
    (await query<any>("select nextval('public.payos_order_code_seq') code")).rows[0].code,
  );
  const payload = buildVietQrPayload({
      bin: property.bank_bin || '970436',
      account: property.bank_account || '0000000000',
      amount,
      addInfo: description,
      holder: property.bank_account_name || 'HOSTIA DEMO HOMESTAY',
    }),
    qr = await vietQrDataUrl({
      bin: property.bank_bin || '970436',
      account: property.bank_account || '0000000000',
      amount,
      addInfo: description,
      holder: property.bank_account_name || 'HOSTIA DEMO HOMESTAY',
    });
  const saved = await query<any>(
    "insert into public.payments(reservation_id,provider,provider_order_id,order_code,amount,status,kind) values($1,'cash',$2,$3,$4,'pending','deposit') returning id",
    [reservation.id, 'DEP-' + crypto.randomBytes(6).toString('hex'), orderCode, amount],
  );
  return {
    deposit_id: saved.rows[0].id,
    amount,
    deposit_pct: pct,
    mode: 'vietqr',
    qr_data_url: qr,
    description,
    guest_name: guestName,
    bank: { name: property.bank_name, account: property.bank_account, holder: property.bank_account_name },
    payload,
    status: 'created',
  };
}
export function depositAmount(total: number, pct: number) {
  return Math.ceil((Number(total) * Number(pct)) / 100 / 1000) * 1000;
}
export function depositReference(code: string, guestName: string) {
  if (!String(guestName || '').trim())
    throw Object.assign(new Error('Cần họ tên khách trước khi tạo QR cọc'), { statusCode: 409 });
  const name = String(guestName)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u0111\u0110]/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const booking = String(code).replace(/-/g, '').toUpperCase();
  return `${booking} ${name.slice(0, Math.max(0, 25 - booking.length - 1))}`.trim();
}

export async function simulatePayment(orderCode: number) {
  const payment = (await query<any>('select amount from public.payments where order_code=$1', [orderCode]))
    .rows[0];
  if (!payment) throw new Error('Payment not found');
  return processWebhook(
    {
      code: '00',
      desc: 'success',
      data: { orderCode, amount: Number(payment.amount), reference: `MOCK-${orderCode}`, code: '00' },
      signature: 'mock',
    },
    async () => {},
  );
}

export async function createPaymentLink(propertyId: string, reservationId: string, port = 3000) {
  const r = (
    await query<any>(
      'select id,code,total,status,hold_expires_at from public.reservations where id=$1 and property_id=$2',
      [reservationId, propertyId],
    )
  ).rows[0];
  if (!r) throw Object.assign(new Error('Không tìm thấy đơn đặt phòng.'), { statusCode: 404 });
  if (r.status !== 'pending_payment' || new Date(r.hold_expires_at) <= new Date())
    throw Object.assign(new Error('Thời gian giữ phòng đã hết.'), { statusCode: 409 });
  const orderCode = Number(
    (await query<any>("select nextval('public.payos_order_code_seq') code")).rows[0].code,
  );
  const real = Boolean(
    process.env.PAYOS_CLIENT_ID && process.env.PAYOS_API_KEY && process.env.PAYOS_CHECKSUM_KEY,
  );
  let checkoutUrl: string | null = real ? null : `http://localhost:${port}/demo-payment/${orderCode}`;
  let qr = real ? '' : await QRCode.toDataURL(`hostia-demo://pay/${orderCode}?amount=${r.total}`);
  if (real) {
    const { PayOS } = await import('@payos/node');
    const payos = new PayOS({
      clientId: process.env.PAYOS_CLIENT_ID!,
      apiKey: process.env.PAYOS_API_KEY!,
      checksumKey: process.env.PAYOS_CHECKSUM_KEY!,
    });
    const link = await payos.paymentRequests.create({
      orderCode,
      amount: Number(r.total),
      description: r.code,
      returnUrl: process.env.PAYOS_RETURN_URL || 'http://localhost:3000',
      cancelUrl: process.env.PAYOS_CANCEL_URL || 'http://localhost:3000',
    });
    checkoutUrl = link.checkoutUrl;
    qr = await QRCode.toDataURL(link.qrCode || link.checkoutUrl);
  }
  const result = await query<any>(
    `insert into public.payments(reservation_id,provider,provider_order_id,order_code,amount,status,checkout_url) values($1,'payos',$2,$3,$4,'pending',$5) returning id`,
    [r.id, String(orderCode), orderCode, r.total, checkoutUrl],
  );
  return {
    payment_id: result.rows[0].id,
    order_code: orderCode,
    amount: r.total,
    checkout_url: checkoutUrl,
    qr_code_url: qr,
    description: r.code,
    mode: real ? 'PAYOS' : 'MOCK',
  };
}
