const COUNTRY_CODES =
  'VN US GB FR DE JP KR CN TW HK SG TH MY ID PH KH LA MM AU NZ CA IN RU IT ES NL BE CH AT SE NO DK FI IE PT PL CZ HU GR TR IL AE SA QA EG ZA NG KE MA BR AR CL CO PE MX UA RO BG HR RS SK SI LT LV EE IS LU MT CY BD PK LK NP MN KZ UZ BN TL MO'.split(
    ' ',
  );

/** Mã điện thoại quốc tế theo mã nước. */
export const DIAL_CODES: Record<string, string> = {
  VN: '84',
  US: '1',
  GB: '44',
  FR: '33',
  DE: '49',
  JP: '81',
  KR: '82',
  CN: '86',
  TW: '886',
  HK: '852',
  SG: '65',
  TH: '66',
  MY: '60',
  ID: '62',
  PH: '63',
  KH: '855',
  LA: '856',
  MM: '95',
  AU: '61',
  NZ: '64',
  CA: '1',
  IN: '91',
  RU: '7',
  IT: '39',
  ES: '34',
  NL: '31',
  BE: '32',
  CH: '41',
  AT: '43',
  SE: '46',
  NO: '47',
  DK: '45',
  FI: '358',
  IE: '353',
  PT: '351',
  PL: '48',
  CZ: '420',
  HU: '36',
  GR: '30',
  TR: '90',
  IL: '972',
  AE: '971',
  SA: '966',
  QA: '974',
  EG: '20',
  ZA: '27',
  NG: '234',
  KE: '254',
  MA: '212',
  BR: '55',
  AR: '54',
  CL: '56',
  CO: '57',
  PE: '51',
  MX: '52',
  UA: '380',
  RO: '40',
  BG: '359',
  HR: '385',
  RS: '381',
  SK: '421',
  SI: '386',
  LT: '370',
  LV: '371',
  EE: '372',
  IS: '354',
  LU: '352',
  MT: '356',
  CY: '357',
  BD: '880',
  PK: '92',
  LK: '94',
  NP: '977',
  MN: '976',
  KZ: '7',
  UZ: '998',
  BN: '673',
  TL: '670',
  MO: '853',
};

export interface Country {
  code: string;
  name: string;
  dial: string;
}

function countryName(code: string) {
  try {
    return new Intl.DisplayNames(['vi'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code; // trình duyệt cũ không có tên nước
  }
}

/** Việt Nam đứng đầu, các nước khác xếp theo tên. */
export const COUNTRIES: Country[] = COUNTRY_CODES.map((code) => ({
  code,
  name: countryName(code),
  dial: DIAL_CODES[code],
})).sort((a, b) => Number(b.code === 'VN') - Number(a.code === 'VN') || a.name.localeCompare(b.name, 'vi'));

const digitsOf = (text: string) => text.replace(/\D/g, '');

/** "+84912345678" thành { country: 'VN', local: '912345678' }. Mã dùng chung (+1 Mỹ/Canada) thì ưu tiên `preferred`. */
export function splitPhone(phone: string, preferred: string) {
  const normalized = phone.replace(/[^\d+]/g, '');
  if (!normalized.startsWith('+')) return { country: preferred, local: phone };
  const digits = normalized.slice(1);
  const matches = COUNTRY_CODES.filter((code) => digits.startsWith(DIAL_CODES[code]));
  if (!matches.length) return { country: preferred, local: normalized };
  const longest = Math.max(...matches.map((code) => DIAL_CODES[code].length));
  const candidates = matches.filter((code) => DIAL_CODES[code].length === longest);
  const country = candidates.includes(preferred) ? preferred : candidates[0];
  return { country, local: digits.slice(longest) };
}

/** Ghép mã nước và số nhân viên gõ, bỏ số 0 đầu. Gõ cả "+…" thì giữ nguyên số quốc tế đó. */
export function joinPhone(country: string, local: string) {
  const text = local.trim();
  if (!text) return '';
  if (text.startsWith('+')) return `+${digitsOf(text)}`;
  return `+${DIAL_CODES[country]}${digitsOf(text).replace(/^0+/, '')}`;
}
