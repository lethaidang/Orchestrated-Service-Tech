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
  return { notice, notify };
}

export function Notice({ notice }: { notice: NoticeState | null }) {
  return (
    <div className={`notice${notice?.isError ? ' error' : ''}`} role="status" hidden={!notice}>
      {notice?.message}
    </div>
  );
}
