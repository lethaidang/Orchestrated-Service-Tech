// Bản khách sạn cũ: văn bản thoả thuận theo mẫu templates/agreement-legal.html. Quán ăn không dùng.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { escapeHtml } from './agreement.js';
export async function legalAgreement(snapshot: any, token: string) {
  const file = path.join(process.cwd(), 'templates', 'agreement-legal.html');
  let template: string;
  try {
    template = await fs.readFile(file, 'utf8');
  } catch {
    return null;
  }
  const country = String(snapshot.country || '')
      .trim()
      .toUpperCase(),
    money = (n: any) => `${Number(n || 0).toLocaleString('vi-VN')} ₫`,
    d = (v: any) =>
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(new Date(v)),
    countryVi = country ? new Intl.DisplayNames(['vi'], { type: 'region' }).of(country) : '',
    countryEn = country ? new Intl.DisplayNames(['en'], { type: 'region' }).of(country) : '';
  const idVi = snapshot.id_type === 'cccd' ? 'căn cước công dân' : 'hộ chiếu',
    idEn = snapshot.id_type === 'cccd' ? 'national ID card' : 'passport';
  const data: any = {
    ...snapshot,
    agreement_link: `/a/${token}`,
    created_at: new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date()),
    guest_full_name: snapshot.full_name,
    guest_phone: snapshot.phone,
    guest_country: `${countryVi} (${countryEn})`,
    id_type_label: `${idVi} / ${idEn}`,
    check_in_date: d(snapshot.check_in),
    check_out_date: d(snapshot.check_out),
    total_amount: money(snapshot.total),
    deposit_amount: money(snapshot.deposit_amount),
    balance_amount: money(snapshot.balance_amount),
    deposit_pct: String(snapshot.deposit_pct),
    payment_description: `${String(snapshot.booking_code || '').replace(/-/g, '')} COC`,
  };
  const html = template.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_m, key) => escapeHtml(data[key] ?? ''));
  if (html.includes('{{')) throw new Error('Legal agreement template contains unresolved placeholders');
  return { html, html_sha256: createHash('sha256').update(html).digest('hex') };
}
