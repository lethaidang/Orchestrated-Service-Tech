import { useCallback, useState } from 'react';
import type { Notify } from '../../shared/ui/notice';

/** Dòng thông báo ở cuối panel, nằm ngoài vùng cuộn nên luôn thấy. */
export function usePanelNotice(): [{ message: string; isError: boolean }, Notify] {
  const [notice, setNotice] = useState({ message: '', isError: false });
  const notify = useCallback<Notify>((message, isError = false) => setNotice({ message, isError }), []);
  return [notice, notify];
}
