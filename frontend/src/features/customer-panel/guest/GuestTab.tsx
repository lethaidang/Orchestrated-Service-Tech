import type { GuestProfileState } from '../useGuestProfile';
import { PhoneField } from './PhoneField';

export function GuestTab({ profile: { values, edit } }: { profile: GuestProfileState }) {
  return (
    <>
      <label className="co-field">
        <span className="co-label">Họ và tên</span>
        <input
          className="co-input"
          name="full_name"
          type="text"
          autoComplete="name"
          placeholder="Nguyễn Văn A"
          value={values.full_name}
          onChange={(event) => edit('full_name', event.target.value)}
        />
      </label>
      <label className="co-field">
        <span className="co-label">Địa chỉ</span>
        <textarea
          className="co-input"
          name="address"
          rows={2}
          maxLength={300}
          autoComplete="street-address"
          placeholder="Số nhà, đường, phường/xã, quận/huyện…"
          value={values.address}
          onChange={(event) => edit('address', event.target.value)}
        />
      </label>
      <PhoneField
        phone={values.phone}
        guestCountry={values.country}
        onChange={(phone) => edit('phone', phone)}
      />
    </>
  );
}
