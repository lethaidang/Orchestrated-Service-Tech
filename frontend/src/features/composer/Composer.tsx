import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
  type Ref,
} from 'react';
import { api, createIdempotencyKey } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { IconButton } from '../../shared/ui/Icon';
import { useInbox } from '../inbox/InboxContext';
import { conversationPath, messagePath } from '../inbox/queries';
import type { Conversation, Message } from '../inbox/types';
import { AttachmentTray } from './AttachmentTray';
import { RecorderBar } from './RecorderBar';
import { TranslateButton } from './TranslateButton';
import { VoiceOutboxRow } from './VoiceOutboxRow';
import { useAttachments } from './useAttachments';
import { useVoiceOutbox } from './useVoiceOutbox';
import { isRecordingSupported, useVoiceRecorder } from './useVoiceRecorder';

export interface ComposerHandle {
  focus: () => void;
  /** Đưa câu mẫu vào ô soạn để nhân viên sửa rồi tự gửi. */
  compose: (text: string) => void;
  startEdit: (message: Message) => void;
  /** Bỏ sửa. Có id thì chỉ bỏ khi đang sửa đúng tin đó. */
  cancelEdit: (messageId?: Message['id']) => void;
  addFiles: (files: File[]) => void;
  isRecording: () => boolean;
  /** Gọi trước khi đổi chat: huỷ ghi âm và sửa tin để không rơi sang khách khác. */
  leaveConversation: () => void;
}

const MAX_HEIGHT = 120;
const FILE_TYPES = 'image/jpeg,image/png,image/webp,image/gif,application/pdf,.docx,.xlsx';

interface ComposerProps {
  ref: Ref<ComposerHandle>;
  conversation: Conversation | undefined;
}

export function Composer({ ref, conversation }: ComposerProps) {
  const { data, status, sendText } = useInbox();
  const conversationId = conversation?.id;
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  /** Tin đang sửa, kèm chữ đang soạn dở để trả lại khi xong. */
  const [editing, setEditing] = useState<{ id: Message['id']; draft: string } | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [translation, setTranslation] = useState('');

  const attachments = useAttachments(conversationId);
  const outbox = useVoiceOutbox(conversationId);
  const recorder = useVoiceRecorder({
    onRecorded: outbox.add,
    onError: status.flash,
  });

  // Đọc trong các hàm bất đồng bộ: nhân viên có thể đã đổi chat hoặc gõ tiếp trong lúc chờ.
  const latest = useRef({ conversationId, text });
  useEffect(() => {
    latest.current = { conversationId, text };
  });

  useLayoutEffect(() => {
    const field = input.current!;
    field.style.height = 'auto';
    field.style.height = text && field.scrollHeight ? `${Math.min(field.scrollHeight, MAX_HEIGHT)}px` : '';
  }, [text]);

  const focus = () => input.current?.focus({ preventScroll: true });

  const cancelEdit = (messageId?: Message['id']) => {
    if (!editing || (messageId !== undefined && String(messageId) !== String(editing.id))) return;
    setText(editing.draft);
    setEditing(null);
  };

  useImperativeHandle(ref, () => ({
    focus,
    compose(value) {
      setEditing(null);
      setText(value);
      focus();
    },
    startEdit(message) {
      setEditing({ id: message.id, draft: editing ? editing.draft : text });
      setText(message.content ?? '');
      focus();
    },
    cancelEdit,
    addFiles: attachments.add,
    isRecording: () => recorder.isActive,
    leaveConversation() {
      recorder.cancel();
      cancelEdit();
      setTranslation('');
    },
  }));

  const saveEdit = async ({ id }: { id: Message['id'] }) => {
    if (!text.trim()) return status.show('Tin nhắn không được để trống.');
    setIsSavingEdit(true);
    try {
      data.upsertMessage(
        await api<Message>(messagePath(id), { method: 'PATCH', json: { text: text.trim() } }),
      );
      cancelEdit(id);
      status.clear();
    } catch (error) {
      status.show(`Không sửa được tin nhắn: ${errorMessage(error)}`);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const sendAttachments = async (id: string) => {
    const unsentCaption = await attachments.send(text.trim());
    if (!unsentCaption) return;
    // Trả lời nhắn kèm về ô soạn nếu còn ở chat này và chưa gõ gì mới, không thì giữ theo tệp.
    if (latest.current.conversationId === id && !latest.current.text) setText(unsentCaption);
    else attachments.keepCaption(id, unsentCaption);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!conversationId || recorder.isActive || isSavingEdit) return;
    if (editing) return void saveEdit(editing);
    if (attachments.isUploading) return;
    if (attachments.items.length) void sendAttachments(conversationId);
    else sendText(conversationId, text);
    setText('');
    setTranslation('');
  };

  const translate = async ({ id, guest_language }: Conversation) => {
    try {
      const result = await api<{ translation?: string }>(`${conversationPath(id)}/translate`, {
        method: 'POST',
        headers: { 'idempotency-key': createIdempotencyKey() },
        json: { text, language: guest_language },
      });
      if (!result.translation) throw new Error('chưa cấu hình AI để dịch');
      if (latest.current.conversationId !== id) return;
      setText(result.translation);
      setTranslation(result.translation);
    } catch (error) {
      status.show(`Dịch không thành công: ${errorMessage(error)}`);
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && editing) {
      event.preventDefault();
      event.stopPropagation(); // không đóng luôn khung chat
      cancelEdit();
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      (event.currentTarget as HTMLTextAreaElement).form?.requestSubmit();
    }
  };
  const handlePaste = (event: ClipboardEvent) => {
    if (!event.clipboardData.files.length) return;
    event.preventDefault();
    attachments.add([...event.clipboardData.files]);
  };

  return (
    <>
      <AttachmentTray
        items={attachments.items}
        isUploading={attachments.isUploading}
        onRemove={attachments.remove}
      />
      <form className={`co-compose${recorder.isActive ? ' recording' : ''}`} onSubmit={submit}>
        {editing && (
          <div className="co-edit-bar">
            <span>Đang sửa tin nhắn</span>
            <button type="button" onClick={() => cancelEdit()}>
              Huỷ
            </button>
          </div>
        )}
        {outbox.item && (
          <VoiceOutboxRow item={outbox.item} onRetry={outbox.retry} onDiscard={outbox.discard} />
        )}
        {recorder.isActive && <RecorderBar recorder={recorder} onDone={focus} />}
        <IconButton
          className="co-attach"
          icon="clip"
          label="Thêm ảnh hoặc tệp (gửi nguyên chất lượng HD)"
          disabled={attachments.isUploading}
          onClick={() => fileInput.current?.click()}
        />
        {isRecordingSupported && (
          <IconButton
            className="co-mic"
            icon="mic"
            label="Ghi âm tin nhắn thoại"
            disabled={Boolean(outbox.item)}
            onClick={() => conversationId && recorder.start(conversationId)}
          />
        )}
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          accept={FILE_TYPES}
          onChange={(event) => {
            attachments.add([...(event.target.files ?? [])]);
            event.target.value = ''; // để chọn lại đúng tệp vừa bỏ
          }}
        />
        <textarea
          ref={input}
          rows={1}
          placeholder="Nhập tin nhắn trả lời khách…"
          aria-label="Tin nhắn"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
        />
        {conversation && (
          <TranslateButton
            language={conversation.guest_language}
            hasText={Boolean(text.trim())}
            onTranslate={() => translate(conversation)}
          />
        )}
        <button
          type="submit"
          className="co-send"
          aria-label="Gửi"
          disabled={isSavingEdit || attachments.isUploading}
        >
          ➤
        </button>
        {translation && (
          <div className="co-translation-preview">Bản dịch để xem và sửa trước khi gửi: {translation}</div>
        )}
      </form>
    </>
  );
}
