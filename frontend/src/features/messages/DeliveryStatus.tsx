import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { useInbox } from '../inbox/InboxContext';
import { messagePath } from '../inbox/queries';
import type { Message } from '../inbox/types';

export function DeliveryStatus({ message, conversationId }: { message: Message; conversationId: string }) {
  const { sendText } = useInbox();
  switch (message.delivery_status) {
    case 'failed':
      return (
        <button
          type="button"
          className="co-retry"
          onClick={() => sendText(conversationId, message.content ?? '')}
        >
          Gửi lỗi · Thử lại
        </button>
      );
    case 'queued':
      return <span>🕓 Đang chờ</span>;
    case 'sending':
      return <span>↗ Đang gửi</span>;
    case 'unknown':
      return <ReconcileActions message={message} />;
    default:
      return <span className="co-ticks">{message.delivery_status === 'read' ? '✓✓' : '✓'}</span>;
  }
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
