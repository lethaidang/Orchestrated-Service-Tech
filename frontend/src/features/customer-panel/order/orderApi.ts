import { api } from '../../../shared/api/client';
import type { Order } from '../../inbox/types';

export const orderPath = (id: string) => `/api/v1/inbox/orders/${encodeURIComponent(id)}`;

type OrderChanges = Partial<
  Pick<Order, 'status' | 'address' | 'delivery_km' | 'delivery_fee' | 'shipper_name' | 'shipper_phone'>
>;

export const patchOrder = (id: string, changes: OrderChanges) =>
  api<Order>(orderPath(id), { method: 'PATCH', json: changes });
