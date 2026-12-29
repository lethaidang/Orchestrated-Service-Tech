import { usePanel } from '../PanelContext';
import { MenuPicker } from './MenuPicker';
import { OrderProgress } from './OrderProgress';

export function OrderTab() {
  const { order } = usePanel();
  return <div className="co-fnb">{order ? <OrderProgress order={order} /> : <MenuPicker />}</div>;
}
