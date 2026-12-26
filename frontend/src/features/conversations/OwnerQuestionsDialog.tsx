import { useQuery } from '@tanstack/react-query';
import { useRef, useState, type KeyboardEvent } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { useInbox } from '../inbox/InboxContext';
import { questionTopicLabel } from './questionTopics';

interface OwnerQuestion {
  id: string;
  topic: string;
  question: string;
}

export function OwnerQuestionsDialog({ onClose }: { onClose: () => void }) {
  const [answeredIds, setAnsweredIds] = useState<string[]>([]);
  const { data, error, isPending } = useQuery({
    queryKey: ['open-questions'],
    queryFn: () => api<OwnerQuestion[]>('/api/v1/inbox/open-questions'),
    gcTime: 0, // mỗi lần mở là tải lại
  });
  const questions = data?.filter((question) => !answeredIds.includes(question.id)) ?? [];

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation(); // không đóng luôn khung chat phía sau
    onClose();
  };

  return (
    <div
      className="co-questions-overlay"
      onClick={(event) => event.target === event.currentTarget && onClose()}
      onKeyDown={closeOnEscape}
    >
      <section
        className="co-questions-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="co-questions-title"
      >
        <h2 id="co-questions-title">Câu cần chủ nhà trả lời</h2>
        <button type="button" className="co-btn" autoFocus onClick={onClose}>
          Đóng
        </button>
        <div className="co-questions-list">
          {isPending && <div className="co-placeholder">Đang tải câu hỏi…</div>}
          {error && <div className="co-placeholder">Không tải được câu hỏi: {errorMessage(error)}</div>}
          {data && !questions.length && (
            <div className="co-placeholder">
              {data.length ? 'Đã trả lời hết câu hỏi.' : 'Chưa có câu hỏi nào cần chủ nhà trả lời.'}
            </div>
          )}
          {questions.map((question) => (
            <QuestionCard
              key={question.id}
              question={question}
              onAnswered={() => setAnsweredIds((ids) => [...ids, question.id])}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function QuestionCard({ question, onAnswered }: { question: OwnerQuestion; onAnswered: () => void }) {
  const { status } = useInbox();
  const answer = useRef<HTMLTextAreaElement>(null);
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    const text = answer.current!.value;
    if (!text.trim()) return answer.current!.focus();
    setIsSaving(true);
    try {
      await api(`/api/v1/inbox/open-questions/${encodeURIComponent(question.id)}/answer`, {
        method: 'POST',
        json: { answer: text },
      });
      onAnswered();
    } catch (error) {
      status.show(`Không lưu được câu trả lời: ${errorMessage(error)}`);
      setIsSaving(false);
    }
  };

  return (
    <article className="co-owner-question">
      <strong>{questionTopicLabel(question.topic)}</strong>
      <p>{question.question}</p>
      <textarea ref={answer} placeholder="Câu trả lời của chủ nhà" aria-label="Câu trả lời của chủ nhà" />
      <button type="button" className="co-btn primary" disabled={isSaving} onClick={save}>
        Lưu
      </button>
    </article>
  );
}
