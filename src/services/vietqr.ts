export function crc16ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(id: string, value: string): string {
  return id + String(value.length).padStart(2, '0') + value;
}

function asciiUpper(raw: string, maxLen: number): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .trim();
}

export function buildVietQrPayload(opts: {
  bin: string;
  account: string;
  amount: number;
  addInfo?: string;
  holder?: string;
}) {
  const bin = String(opts.bin || '').replace(/\D/g, '');
  const account = String(opts.account || '').replace(/\s+/g, '');
  const amount = Math.max(0, Math.round(Number(opts.amount) || 0));
  const holder = asciiUpper(opts.holder || 'HOSTIA', 25) || 'HOSTIA';
  const addInfo = asciiUpper(opts.addInfo || '', 25);

  const bankNode = tlv('00', bin) + tlv('01', account);
  const merchantAccount = tlv('00', 'A000000727') + tlv('01', bankNode) + tlv('02', 'QRIBFTTA');

  let body =
    tlv('00', '01') +
    tlv('01', amount > 0 ? '12' : '11') +
    tlv('38', merchantAccount) +
    tlv('53', '704');

  if (amount > 0) body += tlv('54', String(amount));
  body += tlv('58', 'VN') + tlv('59', holder) + tlv('60', 'VIETNAM');
  if (addInfo) body += tlv('62', tlv('08', addInfo));

  const toSign = body + '6304';
  return toSign + crc16ccitt(toSign);
}
