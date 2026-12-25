import { formatMoney } from '../../../shared/lib/format';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { usePanel } from '../PanelContext';
import { patchOrder } from '../order/orderApi';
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

export function DeliveryTab({ deliveryAddress }: { deliveryAddress: DeliveryQuote | null }) {
  const { order, setOrder, profile, updateDraft } = usePanel();
  const deliveryOrder = order?.fulfillment === 'delivery' ? order : null;

  const pickAddress = async (quote: DeliveryQuote) => {
    updateDraft({ delivery: quote });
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
    <div className="co-fnb">
      <AddressPicker
        currentAddress={deliveryAddress?.address || profile.values.address}
        successMessage={deliveryOrder ? 'Đã đổi địa chỉ giao của đơn.' : 'Đã chọn địa chỉ giao.'}
        onPick={pickAddress}
      />
      {deliveryAddress && <RouteCard delivery={deliveryAddress} />}
      {deliveryOrder && <ShipperCard key={deliveryOrder.id} order={deliveryOrder} />}
      <div className="co-map-frame">
        <iframe title="Bản đồ giao hàng" loading="lazy" src={mapUrl(deliveryAddress)} />
      </div>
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
