import { useEffect, useRef, useState } from 'react';
import { CountryPicker } from './CountryPicker';
import { DIAL_CODES, joinPhone, splitPhone } from './phone';

interface PhoneFieldProps {
  /** Số đầy đủ dạng +84912345678. */
  phone: string;
  guestCountry: string;
  onChange: (phone: string) => void;
}

export function PhoneField({ phone, guestCountry, onChange }: PhoneFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const [pickedCountry, setPickedCountry] = useState('');
  // Giữ nguyên chữ nhân viên gõ; rời ô thì hiện lại dạng đã tách mã nước.
  const [typed, setTyped] = useState<string | null>(null);
  const preferred = pickedCountry || (DIAL_CODES[guestCountry] ? guestCountry : 'VN');
  const { country, local } = phone ? splitPhone(phone, preferred) : { country: preferred, local: '' };
  const text = typed ?? local;
  // Số được đổi từ ngoài (vd. "✦ Tích hợp" điền số khách) khi ô đang giữ chữ gõ: hiện số mới.
  useEffect(() => {
    setTyped((current) => (current !== null && joinPhone(country, current) !== phone ? null : current));
  }, [phone, country]);

  const pickCountry = (code: string) => {
    setPickedCountry(code);
    if (text.trim()) onChange(joinPhone(code, text));
    input.current?.focus();
  };

  return (
    <label className="co-field" htmlFor="co-phone-local">
      <span className="co-label">Số điện thoại</span>
      <span className="co-phone">
        <CountryPicker value={country} onPick={pickCountry} />
        <input
          ref={input}
          id="co-phone-local"
          className="co-input"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="912 345 678"
          value={text}
          onChange={(event) => {
            setTyped(event.target.value);
            onChange(joinPhone(country, event.target.value));
          }}
          onBlur={() => setTyped(null)}
        />
      </span>
    </label>
  );
}
