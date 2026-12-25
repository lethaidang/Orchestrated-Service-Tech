import { createContext, useContext, type RefObject } from 'react';
import type { ComposerHandle } from '../composer/Composer';
import type { InboxData } from './useInboxData';
import type { StatusMessage } from './useStatusMessage';
import type { InboxEvent } from './types';

export interface InboxContextValue {
  data: InboxData;
  status: StatusMessage;
  /** Ô soạn tin: các phần khác nhờ nó chèn câu mẫu, sửa tin, nhận tệp kéo thả. */
  composer: RefObject<ComposerHandle | null>;
  selectConversation: (id: string) => void;
  sendText: (conversationId: string, text: string) => void;
  /** Panel Tích hợp nghe sự kiện đơn, đặt bàn, hồ sơ của chat đang mở. */
  subscribe: (listener: (event: InboxEvent) => void) => () => void;
}

export const InboxContext = createContext<InboxContextValue | null>(null);

export function useInbox() {
  const value = useContext(InboxContext);
  if (!value) throw new Error('useInbox phải nằm trong InboxContext');
  return value;
}
