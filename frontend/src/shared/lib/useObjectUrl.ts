import { useEffect, useState } from 'react';

/** Link tạm để hiện một Blob; tự thu hồi khi đổi Blob hoặc gỡ component. */
export function useObjectUrl(blob: Blob | null | undefined) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!blob) return;
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
      setUrl('');
    };
  }, [blob]);
  return url;
}
