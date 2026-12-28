import { api } from '../../../shared/api/client';
import type { Order } from '../../inbox/types';

export const orderPath = (id: string) => `/api/v1/inbox/orders/${encodeURIComponent(id)}`;

type OrderChanges = Partial<
  Pick<Order, 'status' | 'address' | 'delivery_km' | 'delivery_fee' | 'shipper_name' | 'shipper_phone'>
>;

export const patchOrder = (id: string, changes: OrderChanges) =>
  api<Order>(orderPath(id), { method: 'PATCH', json: changes });

export interface CourierQuote {
  service: 'INSTANT' | 'SAME_DAY';
  vehicle: 'BIKE' | 'CAR';
  fee: number;
  eta_minutes: number | null;
}
export interface CourierChoice {
  service?: CourierQuote['service'];
  vehicle?: CourierQuote['vehicle'];
  cod?: boolean;
  note?: string;
  to?: { lat: number; lon: number };
}

/** Đặt tài xế (Grab; máy chủ chưa có khoá Grab thì chế độ thử). */
export const courierApi = {
  quote: (id: string, choice: CourierChoice) =>
    api<{ provider: 'grab' | 'demo'; live: boolean; quotes: CourierQuote[] }>(
      `${orderPath(id)}/courier/quote`,
      {
        method: 'POST',
        json: choice,
      },
    ),
  book: (id: string, choice: CourierChoice) =>
    api<Order>(`${orderPath(id)}/courier`, { method: 'POST', json: choice }),
  refresh: (id: string) => api<Order>(`${orderPath(id)}/courier/refresh`, { method: 'POST' }),
  cancel: (id: string) => api<Order>(`${orderPath(id)}/courier`, { method: 'DELETE' }),
};
