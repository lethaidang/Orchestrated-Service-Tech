import { describe, expect, it } from 'vitest';
import { COUNTRIES, joinPhone, splitPhone } from './phone';

describe('số điện thoại', () => {
  it('tách mã nước, ưu tiên mã dài nhất', () => {
    expect(splitPhone('+84912345678', 'US')).toEqual({ country: 'VN', local: '912345678' });
    expect(splitPhone('+85512345678', 'VN')).toEqual({ country: 'KH', local: '12345678' });
  });

  it('mã dùng chung thì giữ nước đang chọn', () => {
    expect(splitPhone('+1 415 555 0100', 'CA').country).toBe('CA');
    expect(splitPhone('+1 415 555 0100', 'VN').country).toBe('US');
  });

  it('số không có mã nước hoặc mã lạ thì không đoán', () => {
    expect(splitPhone('0912345678', 'VN')).toEqual({ country: 'VN', local: '0912345678' });
    expect(splitPhone('+000123', 'VN')).toEqual({ country: 'VN', local: '+000123' });
  });

  it('ghép số: bỏ số 0 đầu, giữ số quốc tế gõ sẵn', () => {
    expect(joinPhone('VN', '0912 345 678')).toBe('+84912345678');
    expect(joinPhone('VN', '+81 90 1234')).toBe('+81901234');
    expect(joinPhone('VN', '  ')).toBe('');
  });

  it('Việt Nam đứng đầu danh sách nước', () => {
    expect(COUNTRIES[0].code).toBe('VN');
  });
});
