import { useState } from 'react';
import { api, ApiError, createIdempotencyKey } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { useInbox } from '../inbox/InboxContext';
import { conversationPath } from '../inbox/queries';
import type { Message } from '../inbox/types';

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const ALLOWED_TYPES =
  /^(image\/(jpeg|png|webp|gif)|application\/pdf|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet))$/;

export interface PendingFile {
  /** Cũng là khoá chống gửi trùng khi gửi lại tệp lỗi. */
  id: string;
  file: File;
  caption?: string;
}

const NO_FILES: PendingFile[] = [];

export function sendAttachment(
  conversationId: string,
  file: Blob,
  params: Record<string, string>,
  idempotencyKey: string,
) {
  return api<Message>(`${conversationPath(conversationId)}/attachments?${new URLSearchParams(params)}`, {
    method: 'POST',
    headers: { 'idempotency-key': idempotencyKey },
    body: file,
  });
}

/** Tệp chờ gửi. Mỗi chat một khay riêng để không gửi nhầm khách. */
export function useAttachments(conversationId: string | undefined) {
  const { data, status } = useInbox();
  const [trays, setTrays] = useState<Record<string, PendingFile[]>>({});
  const [uploadingIds, setUploadingIds] = useState<string[]>([]);
  const items = (conversationId && trays[conversationId]) || NO_FILES;

  const updateTray = (id: string, update: (files: PendingFile[]) => PendingFile[]) =>
    setTrays((all) => ({ ...all, [id]: update(all[id] ?? []) }));
  const drop = (id: string, item: PendingFile) =>
    updateTray(id, (files) => files.filter((file) => file.id !== item.id));

  return {
    items,
    isUploading: conversationId !== undefined && uploadingIds.includes(conversationId),

    add(files: File[]) {
      if (!conversationId) return;
      const accepted = files.filter((file) => {
        const isAllowed = ALLOWED_TYPES.test(file.type);
        if (!isAllowed)
          status.show(`Không hỗ trợ tệp “${file.name}”. Chỉ nhận ảnh JPG/PNG/WEBP/GIF, PDF, Word, Excel.`);
        else if (file.size > MAX_FILE_SIZE) status.show(`“${file.name}” quá lớn (tối đa 20 MB).`);
        return isAllowed && file.size <= MAX_FILE_SIZE;
      });
      updateTray(conversationId, (current) => [
        ...current,
        ...accepted.map((file) => ({ id: createIdempotencyKey(), file })),
      ]);
    },

    remove(item: PendingFile) {
      if (conversationId) drop(conversationId, item);
    },

    keepCaption(id: string, caption: string) {
      updateTray(id, ([first, ...rest]) => (first ? [{ ...first, caption }, ...rest] : rest));
    },

    /** Gửi lần lượt các tệp trong khay. Trả về lời nhắn kèm nếu nó chưa tới khách. */
    async send(typedCaption: string): Promise<string> {
      if (!conversationId) return typedCaption;
      const caption = typedCaption || items[0]?.caption || '';
      let sentCount = 0;
      setUploadingIds((ids) => [...ids, conversationId]);
      try {
        for (const item of items) {
          const params: Record<string, string> = { filename: item.file.name };
          if (sentCount === 0 && caption) params.caption = caption;
          const message = await sendAttachment(conversationId, item.file, params, item.id);
          sentCount += 1;
          drop(conversationId, item);
          if (message.id) data.upsertMessage({ ...message, conversation_id: conversationId });
        }
        data.noteStaffReply(conversationId);
      } catch (error) {
        const isMissingRoute = error instanceof ApiError && error.status === 404;
        const reason = isMissingRoute ? 'máy chủ chưa hỗ trợ gửi tệp' : errorMessage(error);
        status.show(`Gửi tệp không thành công: ${reason}`);
      } finally {
        setUploadingIds((ids) => ids.filter((id) => id !== conversationId));
      }
      return sentCount === 0 ? caption : '';
    },
  };
}
