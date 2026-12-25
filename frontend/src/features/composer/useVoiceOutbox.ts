import { useEffect, useRef, useState } from 'react';
import { createIdempotencyKey } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { useInbox } from '../inbox/InboxContext';
import { sendAttachment } from './useAttachments';
import type { VoiceRecording } from './recordVoice';

export interface OutgoingVoice extends VoiceRecording {
  idempotencyKey: string;
  isSending: boolean;
  error: string;
}

function fileNameOf({ blob, seconds }: VoiceRecording) {
  const type = blob.type.split(';')[0];
  const extension = type === 'audio/mp4' ? 'm4a' : type.split('/')[1];
  return `tin-nhan-thoai-${seconds}s.${extension}`;
}

/** Bản ghi đang gửi hoặc gửi lỗi, mỗi chat một bản. Lỗi thì giữ lại để nhân viên gửi lại, không mất bản ghi. */
export function useVoiceOutbox(conversationId: string | undefined) {
  const { data, status } = useInbox();
  const [items, setItems] = useState<Record<string, OutgoingVoice | undefined>>({});
  const openId = useRef(conversationId);
  useEffect(() => {
    openId.current = conversationId;
  }, [conversationId]);

  const setItem = (id: string, item: OutgoingVoice | undefined) =>
    setItems((all) => ({ ...all, [id]: item }));

  const send = async (id: string, voice: OutgoingVoice) => {
    setItem(id, { ...voice, isSending: true });
    try {
      const message = await sendAttachment(
        id,
        voice.blob,
        { filename: fileNameOf(voice) },
        voice.idempotencyKey,
      );
      setItem(id, undefined);
      if (message.id) data.upsertMessage({ ...message, conversation_id: id });
      data.noteStaffReply(id);
    } catch (error) {
      const reason = error instanceof TypeError ? 'mất kết nối' : errorMessage(error);
      setItem(id, { ...voice, isSending: false, error: reason });
      if (openId.current !== id) status.flash('Có tin nhắn thoại chưa gửi được, mở lại hội thoại đó để gửi.');
    }
  };

  const item = conversationId ? items[conversationId] : undefined;
  return {
    item,
    add(id: string, recording: VoiceRecording) {
      const voice = {
        ...recording,
        idempotencyKey: createIdempotencyKey(),
        isSending: false,
        error: 'micro bị ngắt giữa chừng',
      };
      // Micro bị ngắt thì bản ghi có thể thiếu: để nhân viên quyết định gửi hay bỏ.
      if (recording.wasInterrupted) setItem(id, voice);
      else void send(id, voice);
    },
    retry: () => conversationId && item && send(conversationId, item),
    discard: () => conversationId && setItem(conversationId, undefined),
  };
}
