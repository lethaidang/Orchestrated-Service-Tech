import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { api } from '../../../shared/api/client';
import { formatMoney, formatShortDateTime } from '../../../shared/lib/format';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import type { Order } from '../../inbox/types';
import { usePanel } from '../PanelContext';
import { patchOrder } from '../order/orderApi';
import { AddressPicker } from './AddressPicker';
import { CourierPanel } from './CourierPanel';
import { ShipperCard } from './ShipperCard';
import { isShipInBill } from './deliveryAddress';
import type { DeliveryQuote } from './mapApi';

const SHOP_LOCATION = '10.7651858,106.6871501';
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();

function mapUrl(delivery: DeliveryQuote | null) {
  const base = 'https://maps.google.com/maps?hl=vi&output=embed';
  if (!delivery) return `${base}&q=${SHOP_LOCATION}&z=16`;
  const destination = delivery.to ? `${delivery.to.lat},${delivery.to.lon}` : delivery.address;
  return `${base}&saddr=${SHOP_LOCATION}&daddr=${encodeURIComponent(destination)}`;
}

/**
 * Tab Giao hàng kiểu app gọi xe giao hàng: bản đồ, lộ trình quán → khách, ô địa chỉ luôn sửa được, người nhận,
 * rồi đặt tài xế hoặc giao bằng shipper quán. Khách thanh toán đơn giao xong, địa chỉ khách tự chuyển sang đây.
 */
export function DeliveryTab({ deliveryAddress }: { deliveryAddress: DeliveryQuote | null }) {
  const { order } = usePanel();
  const deliveryOrder = order?.fulfillment === 'delivery' ? order : null;
  return <DeliveryBoard key={deliveryOrder?.id} order={deliveryOrder} deliveryAddress={deliveryAddress} />;
}

function DeliveryBoard({
  order,
  deliveryAddress,
}: {
  order: Order | null;
  deliveryAddress: DeliveryQuote | null;
}) {
  const { setOrder, profile, draft, updateDraft } = usePanel();
  const [mode, setMode] = useState<'courier' | 'shipper'>(
    order?.shipper_name && !order.courier ? 'shipper' : 'courier',
  );
  const { data: shop } = useQuery({
    queryKey: ['shop'],
    queryFn: () => api<{ name?: string; address?: string }>('/api/v1/inbox/shop'),
  });

  // Nhân viên tự chọn vị trí: lưu vào địa chỉ khách; có đơn giao thì gắn luôn vào đơn.
  const pickAddress = async (quote: DeliveryQuote) => {
    updateDraft({ delivery: quote, located: quote.address });
    profile.change({ address: quote.address });
    await profile.save();
    if (!order) return;
    setOrder(
      await patchOrder(order.id, {
        address: quote.address,
        delivery_km: quote.km,
        delivery_fee: quote.fee ?? 0, // ngoài vùng giao: không tự tính ship, bill sẽ nhắc hỏi chủ quán
      }),
    );
  };
  const tripStarted = Boolean(order?.courier && order.courier.status !== 'cancelled');
  const said = profile.values.address.trim();
  const saidElse =
    deliveryAddress && draft.located && plain(draft.located) !== plain(deliveryAddress.address)
      ? draft.located
      : '';

  return (
    <div className="co-fnb co-go">
      <div className="co-map-frame co-go-map">
        <iframe title="Bản đồ giao hàng" loading="lazy" src={mapUrl(deliveryAddress)} />
      </div>
      <div className="co-go-route">
        <div className="co-go-stop from">
          <span className="co-go-dot" aria-hidden="true" />
          <span className="co-go-stop-text">
            <small>Lấy hàng</small>
            <b>{shop?.name || 'Quán'}</b>
            {shop?.address && <span>{shop.address}</span>}
          </span>
        </div>
        <div className="co-go-stop to">
          <span className="co-go-dot" aria-hidden="true" />
          <span className="co-go-stop-text">
            <small>Giao tới</small>
            {deliveryAddress ? (
              <>
                <b>{deliveryAddress.address}</b>
                {saidElse && <span>Khách nói: {saidElse}</span>}
                <span>
                  {deliveryAddress.km == null ? '' : `${deliveryAddress.km.toLocaleString('vi-VN')} km`}
                  {deliveryAddress.minutes ? `, ~${deliveryAddress.minutes} phút` : ''}
                  {deliveryAddress.fee == null
                    ? ', ngoài vùng giao: hỏi lại chủ quán'
                    : `, phí ship ${formatMoney(deliveryAddress.fee)}`}
                </span>
              </>
            ) : (
              <WaitingAddress order={order} said={said} located={draft.located} />
            )}
          </span>
        </div>
      </div>
      {/* tài xế đã nhận chuyến thì không đổi chỗ giao */}
      {!tripStarted && (
        <AddressPicker
          currentAddress={deliveryAddress?.address || said}
          successMessage={
            !order
              ? 'Đã lưu địa chỉ khách.'
              : order.payment_status === 'qr_sent'
                ? 'Đã gắn địa chỉ vào đơn. Tổng bill tính lại theo phí ship mới, xem ở tab Món rồi gửi lại cho khách.'
                : 'Đã gắn địa chỉ giao vào đơn.'
          }
          onPick={pickAddress}
        />
      )}
      {!order && (
        <p className="co-go-next">
          Chưa có đơn giao tận nơi. Lên món chọn “Giao tận nơi” rồi tạo QR; khách thanh toán xong, địa chỉ này
          tự gắn vào đơn.
        </p>
      )}
      {order && <Recipient order={order} />}
      {order && deliveryAddress && (
        <>
          <div className="co-way" role="group" aria-label="Cách giao">
            <button
              type="button"
              className={`co-way-btn${mode === 'courier' ? ' on' : ''}`}
              aria-pressed={mode === 'courier'}
              onClick={() => setMode('courier')}
            >
              <Icon name="truck" />
              Đặt tài xế
            </button>
            <button
              type="button"
              className={`co-way-btn${mode === 'shipper' ? ' on' : ''}`}
              aria-pressed={mode === 'shipper'}
              onClick={() => setMode('shipper')}
            >
              <Icon name="user" />
              Shipper quán
            </button>
          </div>
          {mode === 'courier' ? <CourierPanel order={order} /> : <ShipperCard key={order.id} order={order} />}
        </>
      )}
      {order && <Money order={order} />}
    </div>
  );
}

/** Chưa có địa chỉ giao: chưa có đơn, chờ khách thanh toán, đang tự tìm, hoặc địa chỉ khách nói không khớp bản đồ. */
function WaitingAddress({ order, said, located }: { order: Order | null; said: string; located: string }) {
  if (!order)
    return (
      <>
        <b>
          <em>Chưa chọn vị trí giao</em>
        </b>
        <span>Chọn gợi ý bên dưới để xem km và phí ship.</span>
      </>
    );
  if (order.payment_status !== 'paid')
    return (
      <>
        <b>
          <em>Chờ khách thanh toán</em>
        </b>
        <span>
          Thanh toán xong, địa chỉ khách tự chuyển sang đây. Giao thu hộ (khách trả khi nhận) thì chọn địa chỉ
          ngay bên dưới.
        </span>
      </>
    );
  if (!said)
    return (
      <>
        <b>
          <em>Khách chưa nói địa chỉ</em>
        </b>
        <span>Gõ địa chỉ bên dưới rồi chọn gợi ý.</span>
      </>
    );
  if (located !== said)
    return (
      <b>
        <em>Đang tìm vị trí địa chỉ khách…</em>
      </b>
    );
  return (
    <>
      <b>
        <em>Địa chỉ không khớp vị trí trên bản đồ</em>
      </b>
      <span>Khách nói: {said}. Sửa lại cho đúng rồi chọn gợi ý bên dưới.</span>
    </>
  );
}

/** Người nhận, giờ giao, ghi chú: những thứ tài xế cần biết. */
function Recipient({ order }: { order: Order }) {
  const { profile } = usePanel();
  const name = order.guest_name || profile.values.full_name.trim();
  const phone = order.guest_phone || profile.values.phone.trim();
  return (
    <div className="co-go-card">
      <Line icon="user" label="Người nhận">
        {name || <em>Chưa có, điền ở tab Khách</em>}
        {phone && (
          <>
            {', '}
            <a href={`tel:${phone}`}>{phone}</a>
          </>
        )}
      </Line>
      <Line icon="clock" label="Giờ giao">
        {order.wanted_at ? formatShortDateTime(order.wanted_at) : 'Giao ngay khi xong món'}
      </Line>
      {order.notes && (
        <Line icon="note" label="Dặn">
          {order.notes}
        </Line>
      )}
    </div>
  );
}

/** Tiền món và phí ship thu chung một bill (QR hoặc tài xế thu hộ). Đơn cũ: ship khách trả tài xế khi nhận hàng. */
function Money({ order }: { order: Order }) {
  const isPaid = order.payment_status === 'paid';
  const cod = order.courier && order.courier.status !== 'cancelled' ? order.courier.cod : 0;
  const isInBill = isShipInBill(order);
  const status = (
    <span className={`co-go-paid${isPaid ? ' ok' : ''}`}>
      {isPaid ? 'Đã thu' : cod ? 'Tài xế thu hộ' : 'Chưa thu'}
    </span>
  );
  return (
    <div className="co-go-card">
      <div className="co-go-money">
        <span>Tiền món</span>
        <b>{formatMoney(order.subtotal)}</b>
        {!isInBill && status}
      </div>
      {(isInBill || order.address) && order.delivery_fee != null && (
        <div className="co-go-money">
          <span>Phí ship</span>
          <b>{formatMoney(order.delivery_fee)}</b>
          {!isInBill && <span className="co-go-paid">Khách trả tài xế</span>}
        </div>
      )}
      {isInBill && (
        <div className="co-go-money">
          <span>Tổng bill</span>
          <b>{formatMoney(order.total)}</b>
          {status}
        </div>
      )}
    </div>
  );
}

function Line({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  return (
    <div className="co-go-line">
      <Icon name={icon} />
      <span className="co-go-line-label">{label}</span>
      <span className="co-go-line-value">{children}</span>
    </div>
  );
}
