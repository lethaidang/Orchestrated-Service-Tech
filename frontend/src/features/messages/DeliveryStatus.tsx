import { useState } from 'react';
import { api, createIdempotencyKey } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { sendAttachment } from '../composer/useAttachments';
import { useInbox } from '../inbox/InboxContext';
import { messagePath } from '../inbox/queries';
import type { Message } from '../inbox/types';

export function DeliveryStatus({ message, conversationId }: { message: Message; conversationId: string }) {
  switch (message.delivery_status) {
    case 'failed':
      return <FailedActions message={message} conversationId={conversationId} />;
    case 'queued':
    case 'sending':
      return <span>↗ Đang gửi</span>;
    case 'unknown':
      return <ReconcileActions message={message} />;
    default:
      return <span className="co-ticks">{message.delivery_status === 'read' ? '✓✓' : '✓'}</span>;
  }
}

/** Lỗi hay gặp của kênh, nói lại cho nhân viên biết phải làm gì. Lỗi lạ thì giữ nguyên văn. */
const FAIL_REASONS: [RegExp, string][] = [
  [/outside (of )?(the )?allowed window|24.?hour/i, 'Quá 24 giờ từ tin cuối của khách, kênh không cho gửi.'],
  [/access token is not configured/i, 'Kênh này chưa kết nối. Vào Cài đặt quán để kết nối.'],
  [/access token|session has expired/i, 'Kết nối kênh đã hết hạn. Vào Cài đặt quán để kết nối lại.'],
  [/file attachments are unsupported/i, 'Zalo chỉ nhận ảnh, không nhận tệp này.'],
  [/PUBLIC_BASE_URL/, 'Máy chủ chưa cài địa chỉ web nên chưa gửi được ảnh, tệp.'],
];
const failReason = (error: string) => FAIL_REASONS.find(([pattern]) => pattern.test(error))?.[1] ?? error;

function FailedActions({ message, conversationId }: { message: Message; conversationId: string }) {
  const { data, status, sendText } = useInbox();
  const [isRetrying, setIsRetrying] = useState(false);
  const file = message.attachments?.[0];

  const retryFile = async (url: string) => {
    setIsRetrying(true);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('tệp không còn trên máy chủ, hãy chọn lại tệp');
      const params: Record<string, string> = { filename: file?.name || 'attachment' };
      if (message.content) params.caption = message.content;
      const sent = await sendAttachment(
        conversationId,
        await response.blob(),
        params,
        createIdempotencyKey(),
      );
      data.upsertMessage({ ...sent, conversation_id: conversationId });
      data.noteStaffReply(conversationId);
    } catch (error) {
      status.show(`Gửi lại tệp không thành công: ${errorMessage(error)}`);
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="co-retry"
        disabled={isRetrying}
        onClick={() => (file?.url ? retryFile(file.url) : sendText(conversationId, message.content ?? ''))}
      >
        {isRetrying ? 'Đang gửi lại…' : 'Gửi lỗi · Thử lại'}
      </button>
      {message.error && <span className="co-fail-reason">{failReason(message.error)}</span>}
    </>
  );
}

const CONFIRM_SENT =
  'Chỉ xác nhận khi bạn đã kiểm tra trực tiếp trong Messenger/Zalo và thấy tin đã được gửi. ChatOS sẽ không gửi lại tin này.';
const CONFIRM_NOT_SENT =
  'Chỉ xác nhận khi bạn đã kiểm tra và chắc chắn nhà cung cấp chưa nhận tin. Sau đó bạn có thể gửi lại như một tin nhắn mới.';

/** Mất kết nối giữa lúc gửi nên không biết khách đã nhận chưa: nhân viên kiểm tra trên kênh rồi xác nhận. */
function ReconcileActions({ message }: { message: Message }) {
  const { data, status } = useInbox();
  const reconcile = async (body: { resolution: 'sent' | 'not_sent'; provider_message_id?: string }) => {
    try {
      const result = await api<{ message: Message }>(`${messagePath(message.id)}/reconcile`, {
        method: 'POST',
        json: body,
      });
      data.upsertMessage(result.message);
    } catch (error) {
      status.show(`Không đối soát được: ${errorMessage(error)}`);
    }
  };
  const confirmSent = () => {
    if (!window.confirm(CONFIRM_SENT)) return;
    const providerMessageId = window.prompt('ID tin nhắn từ nhà cung cấp (không bắt buộc):') || '';
    void reconcile({ resolution: 'sent', provider_message_id: providerMessageId });
  };
  const confirmNotSent = () => {
    if (window.confirm(CONFIRM_NOT_SENT)) void reconcile({ resolution: 'not_sent' });
  };
  return (
    <>
      <span className="co-delivery-unknown">⚠ Chưa xác định · cần đối soát</span>
      <button type="button" className="co-reconcile" onClick={confirmSent}>
        Xác nhận đã gửi
      </button>
      <button type="button" className="co-reconcile" onClick={confirmNotSent}>
        Xác nhận chưa gửi
      </button>
    </>
  );
}
