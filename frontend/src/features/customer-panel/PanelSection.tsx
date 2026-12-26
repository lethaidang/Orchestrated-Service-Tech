import type { ReactNode } from 'react';
import type { StatusChip } from './statusChips';
import type { PanelTab } from './usePanelDraft';

interface PanelSectionProps {
  tab: PanelTab;
  title: string;
  chip: StatusChip | null;
  isActive: boolean;
  children: ReactNode;
}

/** Nội dung một tab. Tab không mở chỉ ẩn đi, để chữ đang gõ và bản đồ đang xem không mất khi đổi tab. */
export function PanelSection({ tab, title, chip, isActive, children }: PanelSectionProps) {
  return (
    <section className={`co-sec ${tab}`} hidden={!isActive}>
      <div className="co-sec-head">
        <span className="co-sec-icon" />
        <span className="co-sec-title">{title}</span>
        {chip && <span className={`co-chip-status ${chip.tone}`}>{chip.text}</span>}
      </div>
      {children}
    </section>
  );
}
