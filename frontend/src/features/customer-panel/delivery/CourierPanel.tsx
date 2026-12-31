import { useQuery } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useState } from 'react';
import { errorMessage } from '../../../shared/lib/errors';
import { formatMoney } from '../../../shared/lib/format';
import { Icon } from '../../../shared/ui/Icon';
import type { CourierStatus, CourierTrip, Order } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { usePanel } from '../PanelContext';
import { courierApi, patchOrder, type CourierQuote } from '../order/orderApi';
import { isShipInBill } from './deliveryAddress';

const ACTIVE: CourierStatus[] = ['finding', 'assigned', 'picking_up', 'delivering'];
const POLL_MS = 15_000;
const SERVICE_LABEL: Record<CourierQuote['service'], string> = {
  INSTANT: 'Giao ngay',
  SAME_DAY: 'Giao trong ngày',
};
const VEHICLE_LABEL: Record<CourierQuote['vehicle'], string> = { BIKE: 'Xe máy', CAR: 'Ô tô' };
const STATUS_TITLE: Record<CourierStatus, string> = {
  finding: 'Đang tìm tài xế',
  assigned: 'Tài xế đã nhận, đang tới quán',
  picking_up: 'Tài xế đang lấy hàng ở quán',
  delivering: 'Đang giao tới khách',
  delivered: 'Tài xế báo đã giao',
  cancelled: 'Đã huỷ chuyến',
  failed: 'Chuyến không giao được',
};
const TRIP_STEPS: { label: string; from: CourierStatus[] }[] = [
  { label: 'Tìm tài xế', from: ['finding', 'assigned', 'picking_up', 'delivering', 'delivered'] },
  { label: 'Tới quán', from: ['assigned', 'picking_up', 'delivering', 'delivered'] },
  { label: 'Đang giao', from: ['delivering', 'delivered'] },
  { label: 'Đã giao', from: ['delivered'] },
];

/** Đặt tài xế cho đơn giao hàng như app gọi xe giao hàng: chọn gói, thu hộ, ghi chú, đặt; rồi theo dõi chuyến. */
export function CourierPanel({ order }: { order: Order }) {
  const trip = order.courier;
  if (trip && (ACTIVE.includes(trip.status) || trip.status === 'delivered'))
    return <TripCard order={order} trip={trip} />;
  return <RideBooking order={order} lastTrip={trip ?? null} />;
}

/** Ghi chú cho tài xế: bỏ phần dành cho bếp / phục vụ (dị ứng, số bàn). */
const driverNote = (notes: string | null | undefined) =>
  (notes ?? '')
    .split(' · ')
    .filter((part) => !/^(Dị ứng \/ không ăn:|Bàn )/.test(part))
    .join(' · ');

function ProviderBadge({ live }: { live: boolean }) {
  return live ? (
    <span className="co-ride-badge live">GrabExpress</span>
  ) : (
    <span className="co-ride-badge demo">Chế độ thử</span>
  );
}

function RideBooking({ order, lastTrip }: { order: Order; lastTrip: CourierTrip | null }) {
  const { draft, setOrder } = usePanel();
  const isPaid = order.payment_status === 'paid';
  // toạ độ điểm giao chỉ dùng khi đúng địa chỉ của đơn
  const to = draft.delivery?.address === order.address ? draft.delivery.to : undefined;
  const [service, setService] = useState<CourierQuote['service']>('INSTANT');
  const [cod, setCod] = useState(!isPaid);
  const [note, setNote] = useState(driverNote(order.notes));
  const { data, error, isPending } = useQuery({
    queryKey: ['courier-quote', order.id, order.address],
    queryFn: () => courierApi.quote(order.id, { ...(to && { to }) }),
    staleTime: 60_000,
  });
  const quotes = data?.quotes ?? [];
  const chosen = quotes.find((quote) => quote.service === service) ?? quotes[0];

  const book = async () => {
    if (!chosen) throw new Error('Chưa có giá giao, thử lại sau ít phút.');
    setOrder(
      await courierApi.book(order.id, {
        service: chosen.service,
        vehicle: chosen.vehicle,
        cod: !isPaid && cod,
        note,
        ...(to && { to }),
      }),
    );
  };

  return (
    <div className="co-ride">
      <div className="co-ride-head">
        <strong>Đặt tài xế</strong>
        {data && <ProviderBadge live={data.live} />}
      </div>
      {data && !data.live && (
        <p className="co-ride-demo">
          Chưa kết nối Grab. Đặt thử để xem cách chạy: không gọi hãng, không có tài xế thật, giá theo bảng
          ship của quán.
        </p>
      )}
      {lastTrip && <p className="co-fnb-hint">{STATUS_TITLE[lastTrip.status]}. Có thể đặt lại.</p>}
      {isPending && <p className="co-fnb-hint">Đang lấy giá giao…</p>}
      {error && <p className="co-fnb-hint bad">Không lấy được giá: {errorMessage(error)}</p>}
      {quotes.length > 0 && (
        <div className="co-ride-options" role="radiogroup" aria-label="Gói giao">
          {quotes.map((quote) => {
            const isOn = quote === chosen;
            return (
              <button
                key={quote.service + quote.vehicle}
                type="button"
                role="radio"
                aria-checked={isOn}
                className={`co-ride-option${isOn ? ' on' : ''}`}
                onClick={() => setService(quote.service)}
              >
                <span className="co-ride-option-icon">
                  <Icon name="truck" />
                </span>
                <span className="co-ride-option-text">
                  <b>{SERVICE_LABEL[quote.service]}</b>
                  <small>
                    {VEHICLE_LABEL[quote.vehicle]}
                    {quote.eta_minutes ? `, giao trong ~${quote.eta_minutes} phút` : ', giao trong ngày'}
                  </small>
                </span>
                <b className="co-ride-option-fee">{formatMoney(quote.fee)}</b>
              </button>
            );
          })}
        </div>
      )}
      {isPaid ? (
        <p className="co-ride-paid">Khách đã thanh toán, tài xế không thu tiền món.</p>
      ) : (
        <label className="co-ride-cod">
          <input type="checkbox" checked={cod} onChange={(event) => setCod(event.target.checked)} />
          <span>
            Tài xế thu hộ {isShipInBill(order) ? 'cả món và ship' : 'tiền món'}{' '}
            <b>{formatMoney(order.total)}</b>
          </span>
        </label>
      )}
      <label className="co-bill-field">
        <span className="co-bill-label">Ghi chú cho tài xế</span>
        <input
          className="co-input"
          maxLength={200}
          placeholder="Gọi trước khi tới, gửi bảo vệ…"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <ActionButton
        className="primary co-ride-go"
        disabled={!chosen || (!isPaid && !cod)}
        onAction={book}
        successMessage={data?.live ? 'Đã đặt tài xế Grab.' : 'Đã đặt thử (không có tài xế thật).'}
      >
        {chosen ? `Đặt tài xế · ${formatMoney(chosen.fee)}` : 'Đặt tài xế'}
      </ActionButton>
      {!isPaid && !cod && (
        <p className="co-fnb-hint">Khách chưa thanh toán: bật thu hộ, hoặc chờ khách chuyển khoản rồi đặt.</p>
      )}
    </div>
  );
}

function TripCard({ order, trip }: { order: Order; trip: CourierTrip }) {
  const { setOrder, notify } = usePanel();
  const isActive = ACTIVE.includes(trip.status);
  const refresh = async () => setOrder(await courierApi.refresh(order.id));
  const poll = useEffectEvent(() => {
    refresh().catch((error) => notify(`Chưa cập nhật được chuyến: ${errorMessage(error)}`, true));
  });
  useEffect(() => {
    if (!isActive) return;
    const timer = setInterval(() => poll(), POLL_MS);
    return () => clearInterval(timer);
  }, [isActive, order.id]);

  const cancel = async () => {
    if (!window.confirm('Huỷ chuyến tài xế này?')) return false;
    setOrder(await courierApi.cancel(order.id));
  };
  const complete = async () => {
    const question = `Khách đã nhận đơn ${order.code}? Khách sẽ nhận lời chúc ngon miệng và cảm ơn.`;
    if (!window.confirm(question)) return false;
    setOrder(await patchOrder(order.id, { status: 'completed' }));
  };
  const driver = trip.driver;
  const initials = (driver?.name || 'TX')
    .split(/\s+/)
    .slice(-2)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase();

  return (
    <div className="co-ride trip">
      <div className="co-ride-head">
        <strong>{STATUS_TITLE[trip.status]}</strong>
        <ProviderBadge live={trip.live} />
      </div>
      <ol className="co-ride-steps" aria-label="Tiến trình chuyến">
        {TRIP_STEPS.map((step) => (
          <li key={step.label} className={step.from.includes(trip.status) ? 'done' : ''}>
            {step.label}
          </li>
        ))}
      </ol>
      {driver ? (
        <div className="co-ride-driver">
          <span className="co-ride-avatar" aria-hidden="true">
            {initials}
          </span>
          <span className="co-ride-driver-text">
            <b>{driver.name || 'Tài xế'}</b>
            <small>{[driver.plate, driver.vehicle].filter(Boolean).join(', ') || 'Chưa có biển số'}</small>
          </span>
          {driver.phone && (
            <a className="co-btn" href={`tel:${driver.phone}`}>
              <Icon name="phone" />
              Gọi
            </a>
          )}
        </div>
      ) : (
        <p className="co-fnb-hint">Hãng đang tìm tài xế gần quán, thường mất vài phút.</p>
      )}
      <dl className="co-ride-meta">
        <div>
          <dt>Mã chuyến</dt>
          <dd>{trip.delivery_id}</dd>
        </div>
        {trip.fee != null && (
          <div>
            <dt>Phí giao</dt>
            <dd>{formatMoney(trip.fee)}</dd>
          </div>
        )}
        <div>
          <dt>Thu hộ</dt>
          <dd>{trip.cod ? formatMoney(trip.cod) : 'Không'}</dd>
        </div>
      </dl>
      {!trip.live && <p className="co-ride-demo">Chuyến thử: tài xế và trạng thái là giả lập.</p>}
      <div className="co-ride-actions">
        {trip.tracking_url && (
          <a className="co-btn" href={trip.tracking_url} target="_blank" rel="noreferrer">
            Theo dõi
          </a>
        )}
        {isActive && <ActionButton onAction={refresh}>Cập nhật</ActionButton>}
        {(trip.status === 'finding' || trip.status === 'assigned') && (
          <ActionButton onAction={cancel} successMessage="Đã huỷ chuyến.">
            Huỷ chuyến
          </ActionButton>
        )}
      </div>
      {trip.status === 'delivered' && order.status !== 'completed' && (
        <ActionButton
          className="primary co-ride-go"
          onAction={complete}
          successMessage="Đã hoàn tất đơn và gửi lời cảm ơn cho khách."
        >
          ✓ Đã giao thành công, báo khách
        </ActionButton>
      )}
      {order.status === 'completed' && (
        <p className="co-fnb-hint">Đơn đã hoàn tất, đã gửi lời cảm ơn cho khách.</p>
      )}
    </div>
  );
}
