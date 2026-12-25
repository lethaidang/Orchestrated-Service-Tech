import { formatNumber } from '../../shared/lib/format';
import { isFull, type Quota } from './planLimits';

/** Báo trước khi gói đã hết chỗ. Không khoá form, vì backend mới là nơi quyết định cuối cùng. */
export function LimitWarning({ quota, unit }: { quota: Quota | null; unit: string }) {
  if (!quota || !isFull(quota)) return null;
  return (
    <p className="notice warn">
      Gói hiện tại đã dùng hết {formatNumber(quota.limit)} {unit}. Bạn cần nâng gói trước khi thêm mới.
    </p>
  );
}
