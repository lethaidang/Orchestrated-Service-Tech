import { useMemo, useState } from 'react';

const FLASH_MS = 8000;

export interface StatusMessage {
  show: (text: string) => void;
  /** Báo rồi tự ẩn, trừ khi đã có thông báo khác thay chỗ. */
  flash: (text: string) => void;
  clear: () => void;
}

export function useStatusMessage(): [string, StatusMessage] {
  const [text, setText] = useState('');
  const status = useMemo<StatusMessage>(
    () => ({
      show: setText,
      flash: (message) => {
        setText(message);
        setTimeout(() => setText((current) => (current === message ? '' : current)), FLASH_MS);
      },
      clear: () => setText(''),
    }),
    [],
  );
  return [text, status];
}
