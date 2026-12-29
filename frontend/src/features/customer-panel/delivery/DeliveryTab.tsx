import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { api } from '../../../shared/api/client';
import { formatMoney, formatShortDateTime } from '../../../shared/lib/format';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import type { Order } from '../../inbox/types';
import { usePanel } from '../PanelContext';
import { cartTotals } from '../order/menu';
import { patchOrder } from '../order/orderApi';
import { wayOf } from '../usePanelDraft';
import { AddressPicker } from './AddressPicker';
import { CourierPanel } from './CourierPanel';
import { ShipperCard } from './ShipperCard';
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

/** Tab Giao hàng kiểu app gọi xe giao hàng: bản đồ, lộ trình quán → khách, người nhận, rồi đặt tài xế hoặc giao bằng shipper quán. */
export function DeliveryTab({ deliveryAddress }: { deliveryAddress: DeliveryQuote | null }) {
  const { order, setOrder, profile, draft, updateDraft } = usePanel();
  const deliveryOrder = order?.fulfillment === 'delivery' ? order : null;
  const [isEditing, setIsEditing] = useState(false);
  const [mode, setMode] = useState<'courier' | 'shipper'>(
    deliveryOrder?.shipper_name && !deliveryOrder.courier ? 'shipper' : 'courier',
  );
  const { data: shop } = useQuery({
    queryKey: ['shop'],
    queryFn: () => api<{ name?: string; address?: string }>('/api/v1/inbox/shop'),
  });

  const pickAddress = async (quote: DeliveryQuote) => {
    // Chọn địa chỉ giao: đơn đang lên chuyển sang giao tận nơi.
    // located: địa chỉ tab Khách đổi theo địa chỉ vừa chọn, panel không tự tìm lại
    updateDraft({
      delivery: quote,
      located: quote.address,
      orderOptions: { ...draft.orderOptions, way: 'delivery' },
    });
    setIsEditing(false);
    profile.change({ address: quote.address });
    await profile.save();
    if (!deliveryOrder) return;
    // Đơn đã thanh toán vẫn đổi được: phí ship khách trả riêng cho shipper.
    setOrder(
      await patchOrder(deliveryOrder.id, {
        address: quote.address,
        delivery_km: quote.km,
        ...(quote.fee != null && { delivery_fee: quote.fee }),
      }),
    );
  };
  const tripStarted = Boolean(deliveryOrder?.courier && deliveryOrder.courier.status !== 'cancelled');
  // Địa chỉ khách nói mà bản đồ không khớp: để trống, nhân viên sửa rồi chọn gợi ý.
  const notFound = !deliveryAddress && draft.located !== '';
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
            <b>
              {deliveryAddress?.address || (
                <em>{notFound ? 'Địa chỉ không khớp vị trí trên bản đồ' : 'Chưa chọn địa chỉ'}</em>
              )}
            </b>
            {notFound && <span>Khách nói: {draft.located}. Sửa lại cho đúng rồi chọn gợi ý bên dưới.</span>}
            {saidElse && <span>Khách nói: {saidElse}</span>}
            {deliveryAddress && (
              <span>
                {deliveryAddress.km == null ? '' : `${deliveryAddress.km.toLocaleString('vi-VN')} km`}
                {deliveryAddress.minutes ? `, ~${deliveryAddress.minutes} phút` : ''}
                {deliveryAddress.fee == null
                  ? ', ngoài vùng giao: hỏi lại chủ quán'
                  : `, phí ship ${formatMoney(deliveryAddress.fee)}`}
              </span>
            )}
          </span>
          {deliveryAddress && !tripStarted && (
            <button type="button" className="co-link" onClick={() => setIsEditing((open) => !open)}>
              {isEditing ? 'Đóng' : 'Đổi'}
            </button>
          )}
        </div>
      </div>
      {(!deliveryAddress || isEditing) && (
        <AddressPicker
          currentAddress={deliveryAddress?.address || profile.values.address}
          successMessage={deliveryOrder ? 'Đã đổi địa chỉ giao của đơn.' : 'Đã chọn địa chỉ giao.'}
          onPick={pickAddress}
        />
      )}
      <Recipient order={deliveryOrder} />
      {deliveryOrder ? (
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
          {mode === 'courier' ? (
            <CourierPanel order={deliveryOrder} />
          ) : (
            <ShipperCard key={deliveryOrder.id} order={deliveryOrder} />
          )}
          <Money order={deliveryOrder} />
        </>
      ) : (
        <NextStep hasAddress={deliveryAddress !== null} />
      )}
    </div>
  );
}

/** Người nhận, giờ giao, ghi chú: những thứ tài xế cần biết. */
function Recipient({ order }: { order: Order | null }) {
  const { profile, draft } = usePanel();
  const name = order?.guest_name || profile.values.full_name.trim();
  const phone = order?.guest_phone || profile.values.phone.trim();
  const { time, date, note } = draft.orderOptions;
  const when = order
    ? order.wanted_at
      ? formatShortDateTime(order.wanted_at)
      : 'Giao ngay khi xong món'
    : time
      ? `${time}${date ? ` ngày ${date.split('-').reverse().slice(0, 2).join('/')}` : ' hôm nay'}`
      : 'Giao ngay khi xong món';
  const notes = order ? order.notes : note.trim();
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
        {when}
      </Line>
      {notes && (
        <Line icon="note" label="Dặn">
          {notes}
        </Line>
      )}
    </div>
  );
}

/** Tiền món trả quán (QR hoặc tài xế thu hộ), phí ship khách trả tài xế khi nhận hàng. */
function Money({ order }: { order: Order }) {
  const isPaid = order.payment_status === 'paid';
  const cod = order.courier && order.courier.status !== 'cancelled' ? order.courier.cod : 0;
  return (
    <div className="co-go-card">
      <div className="co-go-money">
        <span>Tiền món</span>
        <b>{formatMoney(order.subtotal)}</b>
        <span className={`co-go-paid${isPaid ? ' ok' : ''}`}>
          {isPaid ? 'Đã thu' : cod ? 'Tài xế thu hộ' : 'Chưa thu'}
        </span>
      </div>
      {order.delivery_fee != null && (
        <div className="co-go-money">
          <span>Phí ship</span>
          <b>{formatMoney(order.delivery_fee)}</b>
          <span className="co-go-paid">Khách trả tài xế</span>
        </div>
      )}
    </div>
  );
}

function NextStep({ hasAddress }: { hasAddress: boolean }) {
  const { draft, updateDraft } = usePanel();
  const portions = cartTotals(draft.cart).portions;
  const isDelivery = wayOf(draft) === 'delivery';
  const text = !hasAddress
    ? 'Gõ địa chỉ khách rồi chọn gợi ý để tính quãng đường và phí ship.'
    : !portions
      ? 'Đã có địa chỉ. Chọn món ở tab Món rồi lên đơn giao tận nơi, sau đó đặt tài xế ở đây.'
      : isDelivery
        ? `Giỏ có ${portions} phần. Lên đơn ở tab Món, rồi quay lại đặt tài xế.`
        : 'Đơn đang để mang về. Đổi sang “Giao tận nơi” ở tab Món.';
  return (
    <div className="co-go-next">
      <p>{text}</p>
      {hasAddress && (
        <button type="button" className="co-btn" onClick={() => updateDraft({ tab: 'order' })}>
          Sang tab Món
        </button>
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
