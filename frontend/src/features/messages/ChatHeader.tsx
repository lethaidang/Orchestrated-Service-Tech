import { useEffect, useReducer, useState } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { formatMoney } from '../../shared/lib/format';
import { Icon } from '../../shared/ui/Icon';
import { GuestAvatar } from '../conversations/GuestAvatar';
import { useInbox } from '../inbox/InboxContext';
import { CHANNELS, ORDER_STATUS, displayName, isOrderOpen } from '../inbox/labels';
import { conversationPath } from '../inbox/queries';
import type { Conversation } from '../inbox/types';
import { aiPauseRemaining } from './aiPause';

export function ChatHeader({ conversation, onBack }: { conversation: Conversation; onBack: () => void }) {
  const isAiPaused = useIsAiPaused(conversation);
  return (
    <>
      <header className="co-head">
        <button type="button" className="co-back" aria-label="Quay lại danh sách" onClick={onBack}>
          <Icon name="back" />
        </button>
        <GuestAvatar conversation={conversation} size={42} showChannel />
        <div className="co-head-info">
          <strong>{displayName(conversation)}</strong>
          <small>
            {CHANNELS[conversation.channel]?.label} ·{' '}
            {isAiPaused ? 'AI tạm dừng, nhân viên trả lời' : 'AI đang tự trả lời'}
          </small>
        </div>
        {isAiPaused && <ResumeAiButton conversation={conversation} />}
      </header>
      <ConversationSummary conversation={conversation} />
    </>
  );
}

/** AI nhường nhân viên khi: vừa nhắn trong 10 phút, hoặc chat đã giao hẳn cho nhân viên. */
function useIsAiPaused(conversation: Conversation) {
  const [, recheck] = useReducer((count: number) => count + 1, 0);
  const remaining = aiPauseRemaining(conversation);

  useEffect(() => {
    if (!remaining || remaining === Infinity) return;
    const timer = setTimeout(recheck, remaining + 500);
    return () => clearTimeout(timer);
  }, [remaining]);

  return remaining > 0;
}

function ResumeAiButton({ conversation }: { conversation: Conversation }) {
  const { data, status } = useInbox();
  const [isResuming, setIsResuming] = useState(false);

  const resume = async () => {
    setIsResuming(true);
    try {
      const changes = await api<Partial<Conversation>>(`${conversationPath(conversation.id)}/handoff`, {
        method: 'POST',
        json: { to: 'ai' },
      });
      data.patchConversation(conversation.id, changes);
      status.flash('AI đã trả lời khách tiếp.');
    } catch (error) {
      status.flash(`Chưa gọi được AI: ${errorMessage(error)}`);
    } finally {
      setIsResuming(false);
    }
  };

  return (
    <button
      type="button"
      className="co-ai-back"
      title="Nhân viên đang can thiệp nên AI tạm dừng. Bấm để AI trả lời khách tiếp (khách đang chờ thì AI trả lời ngay)."
      disabled={isResuming}
      aria-busy={isResuming}
      onClick={resume}
    >
      <span className="co-ai-back-icon" aria-hidden="true">
        ✦
      </span>
      AI trả lời tiếp
      <span className="co-ai-back-arrow" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

/** Dòng dưới tên khách: việc cần nhân viên và đơn đang chờ. Đơn đã thanh toán hoặc đã xong thì ẩn. */
function ConversationSummary({ conversation }: { conversation: Conversation }) {
  const { needs_staff_at, needs_staff_reason, order_code, order_status, order_payment } = conversation;
  const parts: string[] = [];
  if (needs_staff_at) parts.push(needs_staff_reason || 'Cần nhân viên xử lý');
  if (order_code && order_status && order_payment !== 'paid' && isOrderOpen(order_status))
    parts.push(
      [
        conversation.order_fulfillment === 'delivery' ? 'Giao hàng' : 'Mang về',
        order_code,
        ORDER_STATUS[order_status],
        formatMoney(conversation.order_total),
      ].join(' · '),
    );
  return (
    <div className={`co-res${needs_staff_at ? ' needs-staff' : ''}`} hidden={!parts.length}>
      {parts.join('   ')}
    </div>
  );
}
