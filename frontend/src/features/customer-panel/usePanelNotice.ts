import { useCallback, useState } from 'react';
import type { Notify } from '../../shared/ui/notice';

/** Dòng thông báo ở cuối panel, nằm ngoài vùng cuộn nên luôn thấy. */
export function usePanelNotice() {
  const [main, setMain] = useState({ message: '', isError: false });
  const [extra, setExtra] = useState({ message: '', isError: false });
  const notify = useCallback<Notify>((message, isError = false) => {
    setMain({ message, isError });
    setExtra({ message: '', isError: false });
  }, []);
  /** Nối sau thông báo đang hiện (vd. kết quả tìm bản đồ tới sau), không đè mất. */
  const notifyAfter = useCallback<Notify>((message, isError = false) => setExtra({ message, isError }), []);
  const notice = {
    message: [main.message, extra.message].filter(Boolean).join(' '),
    isError: main.isError || extra.isError,
  };
  return { notice, notify, notifyAfter };
}
