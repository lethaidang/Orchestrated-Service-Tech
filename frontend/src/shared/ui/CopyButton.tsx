import { useState, type RefObject } from 'react';

interface CopyButtonProps {
  /** Ô chứa nội dung; được bôi đen để người dùng tự chép khi trình duyệt chặn clipboard. */
  source: RefObject<HTMLInputElement | null>;
  className: string;
  label: string;
}

export function CopyButton({ source, className, label }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(source.current?.value ?? '');
      setCopied(true);
    } catch {
      source.current?.select();
    }
  };
  return (
    <button type="button" className={className} onClick={copy}>
      {copied ? 'Đã sao chép' : label}
    </button>
  );
}
