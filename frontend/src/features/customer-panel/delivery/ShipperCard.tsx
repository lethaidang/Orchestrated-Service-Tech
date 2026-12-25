import { useState } from 'react';
import type { Order } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { usePanel } from '../PanelContext';
import { patchOrder } from '../order/orderApi';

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
