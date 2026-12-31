import { useQuery } from '@tanstack/react-query';
import { api } from '../../../shared/api/client';
import { errorMessage } from '../../../shared/lib/errors';
import { formatClockTime, formatMoney } from '../../../shared/lib/format';
import { useObjectUrl } from '../../../shared/lib/useObjectUrl';
import { useInbox } from '../../inbox/InboxContext';
import { isOrderOpen } from '../../inbox/labels';
import type { Message, Order } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { usePanel } from '../PanelContext';
import { drawBill, type BillData } from './drawBill';
import { orderPath } from './orderApi';

interface Bill {
  data: BillData;
  image: Blob;
}

/** Bill vẽ sẵn ngay khi có đơn để nhân viên xem trước; "Gửi khách" gửi đúng ảnh này. */
function useBill(order: Order) {
  const { savedName } = usePanel().profile;
  return useQuery({
    // Tên khách, món in trên bill, nên đổi thì vẽ lại; có km thì phí ship hết là tạm tính.
    queryKey: ['bill', order.id, order.total, order.delivery_km, order.items, savedName],
    queryFn: async (): Promise<Bill> => {
      const data = await api<BillData>(`${orderPath(order.id)}/qr`);
      return { data, image: await drawBill(data) };
    },
    enabled: savedName !== null && order.payment_status !== 'paid' && isOrderOpen(order.status),
  });
}

export function PaymentStep({ order }: { order: Order }) {
  if (order.payment_status === 'paid')
    return (
      <p className="co-fnb-hint">Đã nhận tiền{order.paid_at && ` lúc ${formatClockTime(order.paid_at)}`}.</p>
    );
  return isOrderOpen(order.status) ? <PendingPayment order={order} /> : null;
}

function PendingPayment({ order }: { order: Order }) {
  const { data } = useInbox();
  const { setOrder, updateDraft } = usePanel();
  const bill = useBill(order);
  const isDelivery = order.fulfillment === 'delivery';
  const wasSent = order.payment_status === 'qr_sent';

  const sendBill = async () => {
    if (!bill.data) throw new Error('Bill chưa tạo xong, đợi một chút rồi bấm lại.');
    if (!bill.data.data.ready && !window.confirm('Bill còn mục cần kiểm tra (⚠). Vẫn gửi cho khách?'))
      return false;
    const result = await api<{ order: Order; message?: Message }>(`${orderPath(order.id)}/send-bill`, {
      method: 'POST',
      body: bill.data.image,
    });
    if (result.message) data.upsertMessage(result.message);
    setOrder(result.order);
  };

  const confirmPaid = async () => {
    const question = `Xác nhận đã nhận ${formatMoney(order.total)} cho đơn ${order.code}? Khách sẽ được báo đã nhận tiền và đang lên món.`;
    if (!window.confirm(question)) return false;
    setOrder(await api<Order>(`${orderPath(order.id)}/paid`, { method: 'POST' }));
    if (isDelivery) updateDraft({ tab: 'ship' }); // bước tiếp theo là đưa mã đơn cho shipper
  };

  const claimed = Boolean(order.transfer_claimed_at);

  return (
    <>
      {claimed && (
        <p className="co-transfer-claim" role="status">
          Khách báo đã chuyển khoản lúc {formatClockTime(order.transfer_claimed_at!)}. Mở app ngân hàng kiểm
          tra, có tiền thì bấm "Đã nhận tiền".
        </p>
      )}
      <BillPreview bill={bill.data} error={bill.error} />
      <div className="co-box-actions">
        <ActionButton
          className={wasSent || claimed ? '' : 'primary'}
          title="Gửi ảnh bill (QR + chi tiết đơn) vào đoạn chat kèm lời nhắn mời khách thanh toán."
          onAction={sendBill}
          successMessage="Đã gửi bill QR cho khách."
        >
          {wasSent ? 'Gửi lại cho khách' : 'Gửi khách'}
        </ActionButton>
        <ActionButton
          className={wasSent || claimed ? 'primary' : ''}
          title="Bấm khi khách đã chuyển khoản. Quán sẽ nhắn khách là đã nhận tiền."
          onAction={confirmPaid}
          successMessage={
            isDelivery
              ? `Đã nhận tiền, mã đơn ${order.code} đã sang tab Giao hàng.`
              : 'Đã nhận tiền và báo khách đang lên món.'
          }
        >
          ✓ Đã nhận tiền
        </ActionButton>
      </div>
    </>
  );
}

function BillPreview({ bill, error }: { bill: Bill | undefined; error: Error | null }) {
  const url = useObjectUrl(bill?.image);
  if (error)
    return (
      <div className="co-bill-card">
        <p className="co-fnb-hint bad">Chưa tạo được bill: {errorMessage(error)}</p>
      </div>
    );
  if (!bill || !url)
    return (
      <div className="co-bill-card">
        <p className="co-fnb-hint">Đang tạo bill QR…</p>
      </div>
    );
  return (
    <div className="co-bill-card">
      <ul className="co-bill-checks">
        {bill.data.checks.map((check) => (
          <li key={check.text} className={check.ok ? 'ok' : 'bad'}>
            {check.ok ? '✓' : '⚠'} {check.text}
          </li>
        ))}
      </ul>
      <img
        className="co-bill-img"
        src={url}
        alt={`Bill QR thanh toán đơn ${bill.data.code}`}
        title="Bấm để xem lớn"
        onClick={() => window.open(url, '_blank')}
      />
    </div>
  );
}
