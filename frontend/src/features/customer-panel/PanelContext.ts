import { createContext, useContext } from 'react';
import type { Notify } from '../../shared/ui/notice';
import type { GuestProfileState } from './useGuestProfile';
import type { OrderAndBooking } from './useOrderAndBooking';
import type { PanelDraftState } from './usePanelDraft';

interface PanelContextValue extends PanelDraftState, OrderAndBooking {
  conversationId: string;
  profile: GuestProfileState;
  notify: Notify;
}

export const PanelContext = createContext<PanelContextValue | null>(null);

/** Dữ liệu của khách đang mở. Chỉ dùng bên trong các tab, khi đã chọn một chat. */
export function usePanel() {
  const value = useContext(PanelContext);
  if (!value) throw new Error('usePanel phải nằm trong PanelContext');
  return value;
}
