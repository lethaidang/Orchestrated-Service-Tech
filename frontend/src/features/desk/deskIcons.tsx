// Biểu tượng nét mảnh cho từng khu, vẽ tay cho khớp nhau; dùng ở cột trái và đầu mỗi khu.
import type { ReactNode } from 'react';
import type { DeskSection } from './sections';

const line = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const SECTION_ICONS: Record<DeskSection | 'cai-dat', ReactNode> = {
  'hop-thu': <path {...line} d="M4 5h16v11H9l-5 4V5zM8 10h8M8 13h5" />,
  'don-hang': <path {...line} d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6M9 16h3" />,
  'dat-ban': <path {...line} d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h3" />,
  'thuc-don': <path {...line} d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM5 17a3 3 0 0 1 3-3h11M9 8h6" />,
  'bao-cao': <path {...line} d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />,
  'cai-dat': (
    <>
      <circle {...line} cx="12" cy="12" r="3" />
      <path
        {...line}
        d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"
      />
    </>
  ),
};

export function LineIcon({
  name,
  className = 'side-icon',
}: {
  name: DeskSection | 'cai-dat';
  className?: string;
}) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      {SECTION_ICONS[name]}
    </svg>
  );
}
