import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../../shared/api/client';
import type { Order } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { usePanel } from '../PanelContext';
import { patchOrder } from '../order/orderApi';

interface Shipper {
  name: string;
  phone: string;
}

/** Đã nhận tiền thì đưa mã đơn cho shipper; giao xong bấm một nút, máy chủ tự nhắn cảm ơn khách. */
export function ShipperCard({ order }: { order: Order }) {
  const { notify } = usePanel();
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(order.code);
      notify(`Đã chép mã ${order.code}.`);
    } catch {
      notify(`Không chép được, anh/chị đọc mã ${order.code} cho shipper nhé.`, true);
    }
  };
  return (
    <div className="co-shipper">
      <div className="co-shipper-code">
        <div>
          <small>Mã đơn đưa shipper</small>
          <strong>{order.code}</strong>
        </div>
        <button type="button" className="co-btn" onClick={copyCode}>
          Chép mã
        </button>
      </div>
      <ShipperStep order={order} />
    </div>
  );
}

function ShipperStep({ order }: { order: Order }) {
  const { setOrder } = usePanel();
  const [name, setName] = useState(order.shipper_name ?? '');
  const [phone, setPhone] = useState(order.shipper_phone ?? '');
  // Shipper quen chủ quán đã lưu ở Cài đặt: bấm một lần là điền tên + số.
  const { data: shop } = useQuery({
    queryKey: ['shop'],
    queryFn: () => api<{ shippers?: Shipper[] }>('/api/v1/inbox/shop'),
  });
  const saved = shop?.shippers ?? [];

  if (order.status === 'completed')
    return <p className="co-fnb-hint">Đã giao thành công, đã gửi lời cảm ơn cho khách.</p>;
  if (order.payment_status !== 'paid')
    return <p className="co-fnb-hint">Khách thanh toán xong mới giao cho shipper.</p>;

  const complete = async () => {
    const question = `Shipper đã giao đơn ${order.code} cho khách? Khách sẽ nhận lời chúc ngon miệng và cảm ơn.`;
    if (!window.confirm(question)) return false;
    setOrder(
      await patchOrder(order.id, {
        ...(name.trim() && { shipper_name: name }),
        ...(phone.trim() && { shipper_phone: phone }),
        status: 'completed',
      }),
    );
  };

  return (
    <>
      {saved.length > 0 && (
        <div className="co-shipper-saved" role="group" aria-label="Shipper quen">
          {saved.map((shipper) => {
            const isOn = shipper.phone === phone.replace(/[^\d+]/g, '');
            return (
              <button
                key={shipper.phone}
                type="button"
                className={`co-choice${isOn ? ' on' : ''}`}
                aria-pressed={isOn}
                onClick={() => {
                  setName(shipper.name);
                  setPhone(shipper.phone);
                }}
              >
                {shipper.name}
              </button>
            );
          })}
        </div>
      )}
      <div className="co-shipper-who">
        <input
          className="co-input"
          placeholder="Tên shipper"
          aria-label="Tên shipper"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <input
          className="co-input"
          type="tel"
          placeholder="SĐT shipper"
          aria-label="Số điện thoại shipper"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
      </div>
      <ActionButton
        className="primary"
        onAction={complete}
        successMessage="Đã giao xong và gửi lời cảm ơn cho khách."
      >
        ✓ Đã giao thành công
      </ActionButton>
    </>
  );
}
