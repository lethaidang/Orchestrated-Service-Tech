import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';

interface ActionMenuProps {
  trigger: string;
  label: string;
  title: string;
  className?: string;
  /** Gọi khi menu vừa mở, để chọn hướng mở không bị khung chứa cắt mất. */
  onOpen?: (menu: HTMLDetailsElement) => void;
  children: ReactNode;
}

/** Nút mở menu nhỏ. Tự đóng khi chọn một mục hoặc bấm ra ngoài. */
export function ActionMenu({ trigger, label, title, className, onOpen, children }: ActionMenuProps) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const closeFromOutside = (event: Event) => {
      if (menu.current?.open && !menu.current.contains(event.target as Node)) menu.current.open = false;
    };
    document.addEventListener('click', closeFromOutside);
    return () => document.removeEventListener('click', closeFromOutside);
  }, []);

  const closeAfterChoice = (event: MouseEvent<HTMLDetailsElement>) => {
    if ((event.target as Element).closest('button')) event.currentTarget.open = false;
  };

  return (
    <details
      ref={menu}
      className={`co-actions${className ? ` ${className}` : ''}`}
      onClick={closeAfterChoice}
      onToggle={(event) => event.currentTarget.open && onOpen?.(event.currentTarget)}
    >
      <summary aria-label={label} title={title}>
        {trigger}
      </summary>
      {children}
    </details>
  );
}
