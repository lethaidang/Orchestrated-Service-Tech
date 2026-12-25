import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../shared/lib/errors';
import type { Notify } from '../../shared/ui/notice';

/** Khoá nút trong lúc gọi API và báo lỗi lên dòng thông báo của trang. */
export function useTask(notify: Notify) {
  const [isBusy, setIsBusy] = useState(false);
  const run = async (task: () => Promise<void>) => {
    setIsBusy(true);
    try {
      await task();
    } catch (error) {
      notify(errorMessage(error), true);
    } finally {
      setIsBusy(false);
    }
  };
  return { isBusy, run };
}

export function useSubmit(notify: Notify, save: (form: HTMLFormElement) => Promise<void>) {
  const { isBusy, run } = useTask(notify);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    void run(() => save(form));
  };
  return { isBusy, onSubmit };
}
