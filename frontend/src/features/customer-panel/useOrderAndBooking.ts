import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import { conversationPath } from '../inbox/queries';
import type { Booking, InboxEvent, Order } from '../inbox/types';

interface Records {
  order: Order | null;
  booking: Booking | null;
}

const NO_RECORDS: Records = { order: null, booking: null };

/** Đơn hoặc bàn đã huỷ coi như chưa có, để khung trở về trống. */
const ignoreCancelled = <T extends { status: string }>(record: T | null | undefined) =>
  record && record.status !== 'cancelled' ? record : null;

/** Khách có thể có nhiều đơn: chỉ nhận bản cập nhật của đơn đang xem hoặc đơn mới hơn. */
function mergeRecord<T extends { id: string; status: string; created_at: string }>(
  current: T | null,
  incoming: T,
) {
  if (current && current.id !== incoming.id) {
    const isNewer = new Date(incoming.created_at) >= new Date(current.created_at);
    if (incoming.status === 'cancelled' || !isNewer) return current;
  }
  return ignoreCancelled(incoming);
}

/** Đơn và lượt đặt bàn gần nhất của khách. */
export function useOrderAndBooking(conversationId: string | null) {
  const queryClient = useQueryClient();
  const queryKey = ['order-and-booking', conversationId];
  const { data = NO_RECORDS, isSuccess } = useQuery({
    queryKey,
    queryFn: async (): Promise<Records> => {
      const { order, booking } = await api<Partial<Records>>(`${conversationPath(conversationId!)}/fnb`);
      return { order: ignoreCancelled(order), booking: ignoreCancelled(booking) };
    },
    enabled: conversationId !== null,
    refetchOnMount: 'always', // mở lại chat thì lấy bản mới nhất
  });

  const update = (change: (records: Records) => Partial<Records>) => {
    queryClient.setQueryData<Records>(queryKey, (records = NO_RECORDS) => ({
      ...records,
      ...change(records),
    }));
  };

  return {
    order: data.order,
    booking: data.booking,
    /** Đã tải xong đơn / bàn của khách từ máy chủ. */
    isLoaded: isSuccess,
    setOrder: (order: Order | null) => update(() => ({ order: ignoreCancelled(order) })),
    setBooking: (booking: Booking | null) => update(() => ({ booking: ignoreCancelled(booking) })),
    applyEvent(event: InboxEvent) {
      if (event.name === 'order.updated') update(({ order }) => ({ order: mergeRecord(order, event.data) }));
      if (event.name === 'booking.updated')
        update(({ booking }) => ({ booking: mergeRecord(booking, event.data) }));
    },
  };
}

export type OrderAndBooking = Omit<ReturnType<typeof useOrderAndBooking>, 'applyEvent'>;
