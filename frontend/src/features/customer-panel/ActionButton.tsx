import { useState, type ReactNode } from 'react';
import { errorMessage } from '../../shared/lib/errors';
import { usePanel } from './PanelContext';

interface ActionButtonProps {
  className?: string;
  title?: string;
  disabled?: boolean;
  /** Trả về false khi nhân viên đổi ý ở hộp xác nhận: không báo thành công. */
  onAction: () => Promise<void | false>;
  successMessage?: string;
  children: ReactNode;
}

/** Nút gọi API trong panel: khoá khi đang chạy, báo kết quả ở cuối panel. */
export function ActionButton(props: ActionButtonProps) {
  const { className, title, disabled, onAction, successMessage, children } = props;
  const { notify } = usePanel();
  const [isBusy, setIsBusy] = useState(false);
  const run = async () => {
    setIsBusy(true);
    try {
      const result = await onAction();
      if (result !== false && successMessage) notify(successMessage);
    } catch (error) {
      notify(errorMessage(error), true);
    } finally {
      setIsBusy(false);
    }
  };
  return (
    <button
      type="button"
      className={`co-btn${className ? ` ${className}` : ''}`}
      title={title}
      disabled={disabled || isBusy}
      onClick={run}
    >
      {children}
    </button>
  );
}
