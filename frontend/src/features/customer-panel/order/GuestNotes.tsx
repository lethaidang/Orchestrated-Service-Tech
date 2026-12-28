import { Icon } from '../../../shared/ui/Icon';

/** Lưu ý về khách (dị ứng, kiêng…) hiện gọn trên đầu tab Món; sửa ở tab Khách. */
export function GuestNotes({ notes, onEdit }: { notes: string; onEdit: () => void }) {
  const text = notes.trim();
  if (!text) return null;
  return (
    <div className="co-guest-notes">
      <Icon name="note" />
      <p>
        <b>Lưu ý khách:</b> {text}
      </p>
      <button type="button" className="co-link" onClick={onEdit}>
        Sửa
      </button>
    </div>
  );
}
