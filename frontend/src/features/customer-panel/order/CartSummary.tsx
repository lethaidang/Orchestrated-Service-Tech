import { api } from '../../../shared/api/client';
import { formatMoney } from '../../../shared/lib/format';
import { Icon } from '../../../shared/ui/Icon';
import { conversationPath } from '../../inbox/queries';
import type { Order } from '../../inbox/types';
import { ActionButton } from '../ActionButton';
import { usePanel } from '../PanelContext';
import { cartTotals } from './menu';

export function CartSummary() {
  const { conversationId, draft, updateDraft, profile, setOrder } = usePanel();
  const { cart, delivery } = draft;
  const { portions, subtotal } = cartTotals(cart);

  const createOrder = async () => {
    if (delivery && delivery.fee == null)
      throw new Error('Địa chỉ nằm ngoài vùng giao. Hỏi lại chủ quán trước khi lên đơn giao.');
    await profile.save(); // máy chủ in tên khách lên bill
    // Đã chọn địa chỉ ở tab Giao hàng thì là đơn giao tận nơi, chưa chọn thì khách tới lấy.
    const fulfillment = delivery
      ? {
          fulfillment: 'delivery',
          address: delivery.address,
          delivery_fee: delivery.fee,
          delivery_km: delivery.km,
        }
      : { fulfillment: 'takeaway' };
    const order = await api<Order>(`${conversationPath(conversationId)}/orders`, {
      method: 'POST',
      json: {
        ...fulfillment,
        items: cart.map(({ menu_item_id, qty }) => ({ menu_item_id, qty })),
        guest_name: profile.values.full_name,
        guest_phone: profile.values.phone,
      },
    });
    updateDraft({ cart: [] });
    setOrder(order);
  };

  return (
    <div className={`co-cart${portions ? '' : ' empty'}`}>
      {portions ? (
        <>
          <div className="co-cart-head">
            <Icon name="dish" />
            <span>Phiếu gọi món</span>
            <span className="co-cart-count">{portions} phần</span>
          </div>
          {cart.map((line) => (
            <div key={line.menu_item_id} className="co-cart-row">
              <span>
                {line.qty} × {line.name}
              </span>
              <b>{formatMoney(line.price * line.qty)}</b>
            </div>
          ))}
          <div className="co-cart-sum">
            <span>Tổng tiền món</span>
            <b>{formatMoney(subtotal)}</b>
          </div>
        </>
      ) : (
        <div className="co-cart-head">Chưa có món nào</div>
      )}
      <ActionButton
        className="primary co-make"
        title="Tạo đơn và bill QR thanh toán; nhân viên xem lại rồi tự bấm gửi khách."
        disabled={!portions}
        onAction={createOrder}
        successMessage="Đã lên đơn. Xem lại bill rồi bấm “Gửi khách”."
      >
        Lên đơn & tạo QR{portions > 0 && ` · ${formatMoney(subtotal)}`}
      </ActionButton>
    </div>
  );
}
