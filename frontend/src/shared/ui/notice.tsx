import { useCallback, useState } from 'react';

export type Notify = (message: string, isError?: boolean) => void;

interface NoticeState {
  message: string;
  isError: boolean;
}

/** Dòng thông báo dùng chung cho trang workspace và platform. */
export function useNotice() {
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const notify = useCallback((message: string, isError = false) => setNotice({ message, isError }), []);
  const dismiss = useCallback(() => setNotice(null), []);
  return { notice, notify, dismiss };
}

interface NoticeProps {
  notice: NoticeState | null;
  onDismiss: () => void;
}

export function Notice({ notice, onDismiss }: NoticeProps) {
  return (
    <div className={`notice floating${notice?.isError ? ' error' : ''}`} hidden={!notice}>
      <span role="status">{notice?.message}</span>
      <button type="button" aria-label="Đóng thông báo" onClick={onDismiss}>
        ×
      </button>
    </div>
  );
}
