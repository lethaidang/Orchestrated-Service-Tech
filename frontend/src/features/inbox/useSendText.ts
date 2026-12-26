import { useMemo } from 'react';
import { api, createIdempotencyKey } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { conversationPath } from './queries';
import type { InboxData } from './useInboxData';
import type { Message } from './types';
import type { StatusMessage } from './useStatusMessage';

/** Gửi lần lượt để giữ đúng thứ tự: nhân viên gõ và gửi liên tục, không phải chờ tin trước. */
export function useSendText(data: InboxData, status: StatusMessage) {
  return useMemo(() => {
    let queue = Promise.resolve();
    // Giữ khoá của tin gửi lỗi: gửi lại cùng nội dung sẽ không tạo tin trùng nếu server đã nhận lần trước.
    const pendingKeys = new Map<string, string>();

    return (conversationId: string, rawText: string) => {
      const text = rawText.trim();
      if (!text) return;
      const fingerprint = `${conversationId}\u0000${text}`;
      const idempotencyKey = pendingKeys.get(fingerprint) ?? createIdempotencyKey();
      pendingKeys.set(fingerprint, idempotencyKey);

      queue = queue.then(async () => {
        try {
          const message = await api<Message>(`${conversationPath(conversationId)}/messages`, {
            method: 'POST',
            headers: { 'idempotency-key': idempotencyKey },
            json: { text },
            acceptBadGateway: true, // kênh báo lỗi nhưng tin đã lưu: hiện tin kèm nút "Thử lại"
          });
          if (message.id) data.upsertMessage({ ...message, conversation_id: conversationId });
          if (pendingKeys.get(fingerprint) === idempotencyKey) pendingKeys.delete(fingerprint);
          data.noteStaffReply(conversationId);
        } catch (error) {
          status.show(`Gửi không thành công: ${errorMessage(error)}`);
        }
      });
    };
  }, [data, status]);
}
