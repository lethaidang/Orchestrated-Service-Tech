import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import type { Notify } from '../../shared/ui/notice';

interface QuickReply {
  id: string;
  title: string;
  text: string;
}

interface QuickRepliesProps {
  notify: Notify;
  onClose: () => void;
  onUse: (text: string) => void;
}

/** Câu trả lời mẫu của quán. Bấm một câu chỉ chèn vào ô soạn, nhân viên tự gửi. */
export function QuickReplies({ notify, onClose, onUse }: QuickRepliesProps) {
  const [isSaving, setIsSaving] = useState(false);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['quick-replies'],
    queryFn: () => api<QuickReply[]>('/api/v1/inbox/quick-replies'),
    gcTime: 0,
  });

  const remove = async ({ id, title }: QuickReply) => {
    if (!window.confirm(`Xoá câu mẫu “${title}”?`)) return;
    try {
      await api(`/api/v1/inbox/quick-replies/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refetch();
    } catch (failure) {
      notify(`Không xoá được câu mẫu: ${errorMessage(failure)}`, true);
    }
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const text = String(fields.get('text')).trim();
    if (!text) return form.querySelector('textarea')?.focus();
    setIsSaving(true);
    try {
      await api('/api/v1/inbox/quick-replies', {
        method: 'POST',
        json: { title: String(fields.get('title')).trim(), text },
      });
      form.reset();
      await refetch();
    } catch (failure) {
      notify(`Không lưu được câu mẫu: ${errorMessage(failure)}`, true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="co-quick">
      <div className="co-quick-head">
        <strong>Câu trả lời mẫu</strong>
        <small>Bấm để chèn vào ô nhắn</small>
        <button type="button" className="co-quick-x" aria-label="Đóng câu trả lời mẫu" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="co-quick-list">
        {isPending && <div className="co-quick-empty">Đang tải…</div>}
        {error && <div className="co-quick-empty">Không tải được: {errorMessage(error)}</div>}
        {data?.length === 0 && (
          <div className="co-quick-empty">Chưa có câu mẫu nào. Tạo câu đầu tiên ở bên dưới.</div>
        )}
        {data?.map((reply) => (
          <div key={reply.id} className="co-quick-row">
            <button
              type="button"
              className="co-quick-item"
              title="Chèn vào ô nhắn"
              onClick={() => onUse(reply.text)}
            >
              <strong>{reply.title}</strong>
              <span>{reply.text}</span>
            </button>
            <button
              type="button"
              className="co-quick-del"
              title="Xoá câu mẫu"
              aria-label={`Xoá câu mẫu ${reply.title}`}
              onClick={() => remove(reply)}
            >
              🗑
            </button>
          </div>
        ))}
      </div>
      <form className="co-quick-form" onSubmit={save}>
        <input
          name="title"
          maxLength={80}
          placeholder="Tên gợi ý (vd. Wifi, Chỗ đậu xe)"
          aria-label="Tên gợi ý"
        />
        <textarea
          name="text"
          rows={3}
          maxLength={2000}
          placeholder="Nội dung câu trả lời gửi khách…"
          aria-label="Nội dung gợi ý"
        />
        <button type="submit" className="co-btn primary" disabled={isSaving}>
          ＋ Lưu gợi ý
        </button>
      </form>
    </section>
  );
}
