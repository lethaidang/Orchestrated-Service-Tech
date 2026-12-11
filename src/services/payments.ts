import { randomInt } from 'node:crypto';
import QRCode from 'qrcode';
import { query, transaction } from '../db.js';
import { broadcast } from '../channels/events.js';
import { buildVietQrPayload } from './vietqr.js';
import { verifyPayosSignature } from '../utils/security.js';

export function depositAmount(total: number, pct = 30) {
  const raw = (Number(total) * Number(pct)) / 100;
  return Math.ceil(raw / 1000) * 1000;
}

export function depositReference(code: string, guestName?: string) {
  const cleanCode = String(code || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '');
  const cleanName = String(guestName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const joined = [cleanCode, cleanName].filter(Boolean).join(' ');
  return joined.slice(0, 25).trim();
}

export function paymentPayload(row: any, extra: any = {}) {
  if (!row) return null;
  return {
    deposit_id: row.id,
    id: row.id,
    reservation_id: row.reservation_id,
    conversation_id: row.conversation_id,
    order_code: row.order_code ? Number(row.order_code) : null,
    amount: Number(row.amount),
    deposit_pct: Number(row.deposit_pct || 30),
    description: row.description,
    qr_data_url: row.qr_data_url || null,
    checkout_url: row.checkout_url || null,
    image_url: row.image_url || null,
    status: row.status,
    paid: row.status === 'paid',
    sent_at: row.deposit_sent_at || null,
    deposit_sent_at: row.deposit_sent_at || null,
    mode: row.provider || 'vietqr',
    bank: row.bank || null,
    guest_name: extra.guest_name || null,
  };
}

export async function createPaymentLink(propertyId: string, reservationId: string, port = 3000) {
  void port;
  const reservation = (
    await query<any>('select * from public.reservations where id=$1 and property_id=$2', [reservationId, propertyId])
  ).rows[0];
  if (!reservation) throw Object.assign(new Error('Không tìm thấy đơn đặt bàn.'), { statusCode: 404 });

  const existing = (
    await query<any>(
      "select * from public.payments where reservation_id=$1 and property_id=$2 and status in ('pending','paid') order by created_at desc limit 1",
      [reservationId, propertyId]
    )
  ).rows[0];
  if (existing) {
    return paymentPayload(existing, { guest_name: reservation.guest_name });
  }

  const property = (await query<any>('select * from public.properties where id=$1', [propertyId])).rows[0];
  if (!property) throw Object.assign(new Error('Không tìm thấy nhà hàng.'), { statusCode: 404 });

  const pct = Number(property.deposit_pct || 30);
  const amount = depositAmount(Number(reservation.total), pct);
  const description = depositReference(reservation.code, reservation.guest_name) || reservation.code;
  const bank = {
    bin: property.bank_bin || '970436',
    name: property.bank_name || 'Vietcombank',
    account: property.bank_account || '0123456789',
    holder: property.bank_holder || property.name || 'CHATOST',
  };

  const vietQr = buildVietQrPayload({
    bin: bank.bin,
    account: bank.account,
    amount,
    addInfo: description,
    holder: bank.holder,
  });
  const qrDataUrl = await QRCode.toDataURL(vietQr, { width: 320, margin: 1 });
  const orderCode = Number(`${Math.floor(Date.now() / 1000)}${randomInt(1000, 9999)}`);

  const inserted = (
    await query<any>(
      `insert into public.payments(property_id, reservation_id, conversation_id, provider, order_code, amount, deposit_pct, description, qr_data_url, status, bank)
       values($1, $2, $3, 'vietqr', $4, $5, $6, $7, $8, 'pending', $9::jsonb)
       returning *`,
      [
        property.id,
        reservation.id,
        reservation.conversation_id || null,
        orderCode,
        amount,
        pct,
        description,
        qrDataUrl,
        JSON.stringify(bank),
      ]
    )
  ).rows[0];

  const payload = paymentPayload(inserted, { guest_name: reservation.guest_name });
  if (reservation.conversation_id) {
    broadcast('deposit.created', payload);
  }
  return payload;
}

export async function markPaidByOrderCode(orderCode: number) {
  if (!Number.isSafeInteger(orderCode) || orderCode <= 0) {
    throw Object.assign(new Error('order_code không hợp lệ.'), { statusCode: 400 });
  }

  const outcome = await transaction(async (run) => {
    const payment = (await run<any>('select * from public.payments where order_code=$1 for update', [orderCode])).rows[0];
    if (!payment) throw Object.assign(new Error('Không tìm thấy giao dịch.'), { statusCode: 404 });

    let updatedRes: any = null;
    let nextStatus = '';
    const wasPaid = payment.status === 'paid';
    if (!wasPaid) {
      await run("update public.payments set status='paid', paid_at=now() where id=$1", [payment.id]);
      const res = (await run<any>('select * from public.reservations where id=$1 for update', [payment.reservation_id])).rows[0];
      if (res) {
        nextStatus = res.status === 'expired' ? 'payment_after_expiry' : 'confirmed';
        await run('update public.reservations set status=$2 where id=$1', [res.id, nextStatus]);
        updatedRes = res;
      }
    }
    return { payment, updatedRes, nextStatus, wasPaid };
  });

  if (!outcome.wasPaid) {
    if (outcome.updatedRes?.conversation_id) {
      broadcast('conversation.updated', {
        id: outcome.updatedRes.conversation_id,
        reservation_id: outcome.updatedRes.id,
        reservation_code: outcome.updatedRes.code,
        reservation_status: outcome.nextStatus,
        reservation_total: Number(outcome.updatedRes.total),
      });
    }
    if (outcome.payment.conversation_id) {
      broadcast('deposit.paid', {
        conversation_id: outcome.payment.conversation_id,
        deposit_id: outcome.payment.id,
        paid: true,
        status: 'paid',
      });
    }
  }

  return { ok: true, order_code: orderCode, status: 'paid' };
}

export async function processWebhook(body: any, verifyWebhook?: (b: any) => Promise<unknown>) {
  if (verifyWebhook) {
    await verifyWebhook(body);
  } else {
    const checksumKey = process.env.PAYOS_CHECKSUM_KEY || '';
    if (!checksumKey) {
      throw Object.assign(new Error('Webhook verification not configured'), { statusCode: 503 });
    }
    if (!verifyPayosSignature(body?.data, body?.signature, checksumKey)) {
      throw Object.assign(new Error('Invalid PayOS webhook signature'), { statusCode: 401 });
    }
  }
  const data = body?.data || body || {};
  const orderCode = Number(data.orderCode || data.order_code);
  if (!Number.isSafeInteger(orderCode) || orderCode <= 0) {
    throw Object.assign(new Error('Missing or invalid orderCode'), { statusCode: 400 });
  }
  return markPaidByOrderCode(orderCode);
}

export async function simulatePayment(orderCode: number) {
  if (!Number.isSafeInteger(orderCode) || orderCode <= 0) {
    throw Object.assign(new Error('order_code is required'), { statusCode: 400 });
  }
  return markPaidByOrderCode(orderCode);
}
