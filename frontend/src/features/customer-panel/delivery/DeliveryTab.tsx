import { formatMoney, formatShortDateTime } from '../../../shared/lib/format';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import type { Order } from '../../inbox/types';
import { usePanel } from '../PanelContext';
import { patchOrder } from '../order/orderApi';
import { cartTotals } from '../order/menu';
import { wayOf } from '../usePanelDraft';
import { AddressPicker } from './AddressPicker';
import { ShipperCard } from './ShipperCard';
import type { DeliveryQuote } from './mapApi';

const SHOP_LOCATION = '10.7651858,106.6871501';

function mapUrl(delivery: DeliveryQuote | null) {
  const base = 'https://maps.google.com/maps?hl=vi&output=embed';
  if (!delivery) return `${base}&q=${SHOP_LOCATION}&z=16`;
  const destination = delivery.to ? `${delivery.to.lat},${delivery.to.lon}` : delivery.address;
  return `${base}&saddr=${SHOP_LOCATION}&daddr=${encodeURIComponent(destination)}`;
}

const STEPS = ['Địa chỉ', 'Lên đơn', 'Thu tiền', 'Shipper', 'Đã giao'];

/** Bước hiện tại của đơn giao: 0 chưa có địa chỉ … 4 đã giao xong. */
function stepOf(order: Order | null, hasAddress: boolean) {
  if (!order) return hasAddress ? 1 : 0;
  if (order.status === 'completed') return 5;
  if (order.payment_status !== 'paid') return 2;
  return 3;
}

export function DeliveryTab({ deliveryAddress }: { deliveryAddress: DeliveryQuote | null }) {
  const { order, setOrder, profile, draft, updateDraft } = usePanel();
  const deliveryOrder = order?.fulfillment === 'delivery' ? order : null;
  const step = stepOf(deliveryOrder, deliveryAddress !== null);

  const pickAddress = async (quote: DeliveryQuote) => {
    // Chọn địa chỉ giao: đơn đang lên chuyển sang giao tận nơi.
    updateDraft({ delivery: quote, orderOptions: { ...draft.orderOptions, way: 'delivery' } });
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

  return (
    <div className="co-fnb co-ship">
      <ol className="co-ship-steps" aria-label="Các bước giao hàng">
        {STEPS.map((label, index) => (
          <li
            key={label}
            className={index < step ? 'done' : index === step ? 'now' : ''}
            aria-current={index === step ? 'step' : undefined}
          >
            {label}
          </li>
        ))}
      </ol>
      <AddressPicker
        currentAddress={deliveryAddress?.address || profile.values.address}
        successMessage={deliveryOrder ? 'Đã đổi địa chỉ giao của đơn.' : 'Đã chọn địa chỉ giao.'}
        onPick={pickAddress}
      />
      {deliveryAddress && <RouteCard delivery={deliveryAddress} />}
      <Recipient order={deliveryOrder} />
      {deliveryOrder ? (
        <>
          <Money order={deliveryOrder} />
          <ShipperCard key={deliveryOrder.id} order={deliveryOrder} />
        </>
      ) : (
        <NextStep hasAddress={deliveryAddress !== null} />
      )}
      <div className="co-map-frame">
        <iframe title="Bản đồ giao hàng" loading="lazy" src={mapUrl(deliveryAddress)} />
      </div>
    </div>
  );
}

/** Người nhận, giờ giao, ghi chú: những thứ shipper cần biết. */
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
    <div className="co-ship-card">
      <span className="co-ship-card-title">Người nhận</span>
      <Line icon="user" label="Tên">
        {name || <em>Chưa có, điền ở tab Khách</em>}
      </Line>
      <Line icon="phone" label="SĐT">
        {phone ? <a href={`tel:${phone}`}>{phone}</a> : <em>Chưa có, điền ở tab Khách</em>}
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

/** Tiền món trả quán (QR), phí ship khách trả shipper khi nhận hàng. */
function Money({ order }: { order: Order }) {
  const isPaid = order.payment_status === 'paid';
  return (
    <div className="co-ship-card">
      <span className="co-ship-card-title">Tiền</span>
      <div className="co-ship-money">
        <span>Tiền món</span>
        <b>{formatMoney(order.subtotal)}</b>
        <span className={`co-ship-paid${isPaid ? ' ok' : ''}`}>{isPaid ? 'Đã thu' : 'Chưa thu'}</span>
      </div>
      {order.delivery_fee != null && (
        <div className="co-ship-money">
          <span>Phí ship</span>
          <b>{formatMoney(order.delivery_fee)}</b>
          <span className="co-ship-paid">Shipper thu</span>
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
    ? 'Gõ địa chỉ khách rồi chọn gợi ý để tính phí ship.'
    : !portions
      ? 'Đã có địa chỉ. Chọn món ở tab Món rồi lên đơn giao tận nơi.'
      : isDelivery
        ? `Giỏ có ${portions} phần. Kiểm tra rồi bấm lên đơn ở tab Món.`
        : 'Đơn đang để mang về. Đổi sang “Giao tận nơi” ở tab Món.';
  return (
    <div className="co-ship-next">
      <p>{text}</p>
      {hasAddress && (
        <button type="button" className="co-btn" onClick={() => updateDraft({ tab: 'order' })}>
          Sang tab Món
        </button>
      )}
    </div>
  );
}

function Line({ icon, label, children }: { icon: IconName; label: string; children: React.ReactNode }) {
  return (
    <div className="co-ship-line">
      <Icon name={icon} />
      <span className="co-ship-line-label">{label}</span>
      <span className="co-ship-line-value">{children}</span>
    </div>
  );
}

function RouteCard({ delivery }: { delivery: DeliveryQuote }) {
  const { address, km, minutes, fee, straight_line } = delivery;
  const travel = straight_line ? ' (đường chim bay)' : minutes ? ` · ~${minutes} phút` : '';
  const isOutOfZone = fee == null;
  return (
    <div className="co-route">
      <RouteStep icon="pin" label="Giao tới" value={address} />
      <RouteStep
        icon="route"
        label="Quãng đường từ quán"
        value={km == null ? '— km' : `${km.toLocaleString('vi-VN')} km${travel}`}
      />
      <RouteStep
        icon="wallet"
        label="Phí ship"
        value={isOutOfZone ? 'Ngoài vùng giao, hỏi lại chủ quán' : formatMoney(fee)}
        className={isOutOfZone ? ' fee out-of-zone' : ' fee'}
      />
    </div>
  );
}

interface RouteStepProps {
  icon: IconName;
  label: string;
  value: string;
  className?: string;
}

function RouteStep({ icon, label, value, className = '' }: RouteStepProps) {
  return (
    <div className={`co-route-step${className}`}>
      <span className="co-route-ico">
        <Icon name={icon} />
      </span>
      <div className="co-route-txt">
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  );
}
