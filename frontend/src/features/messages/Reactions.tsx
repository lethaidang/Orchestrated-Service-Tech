import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { ActionMenu } from '../../shared/ui/ActionMenu';
import { useInbox } from '../inbox/InboxContext';
import { messagePath } from '../inbox/queries';
import type { Message } from '../inbox/types';

const REACTIONS = ['❤️', '😆', '😮', '😢', '😠', '👍'];

/** Mỗi tin có một cảm xúc của quán (gửi sang kênh của khách) và một của khách (chỉ xem). */
function useReaction(message: Message) {
  const { data, status } = useInbox();
  return async (emoji: string | null) => {
    try {
      const { channel_error, ...updated } = await api<Message & { channel_error?: string }>(
        `${messagePath(message.id)}/reaction`,
        { method: 'PUT', json: { emoji } },
      );
      data.upsertMessage(updated);
      if (channel_error) status.show(`Đã thả trong ChatOS nhưng chưa gửi được sang khách: ${channel_error}`);
    } catch (error) {
      status.show(`Không thả được cảm xúc: ${errorMessage(error)}`);
    }
  };
}

export function ReactionPicker({ message }: { message: Message }) {
  const setReaction = useReaction(message);
  return (
    <ActionMenu
      className="co-react"
      trigger="☺"
      label="Thả cảm xúc cho tin nhắn"
      title="Thả cảm xúc"
      onOpen={placePicker}
    >
      <div className="co-react-bar">
        {REACTIONS.map((emoji) => {
          const isCurrent = emoji === message.reaction;
          return (
            <button
              key={emoji}
              type="button"
              className={isCurrent ? 'on' : undefined}
              aria-label={`${isCurrent ? 'Bỏ' : 'Thả'} cảm xúc ${emoji}`}
              onClick={() => setReaction(isCurrent ? null : emoji)}
            >
              {emoji}
            </button>
          );
        })}
      </div>
    </ActionMenu>
  );
}

/** Sát mép trên khung tin nhắn thì mở xuống dưới để không bị che. */
function placePicker(details: HTMLDetailsElement) {
  const trigger = details.querySelector('summary')!.getBoundingClientRect();
  const bar = details.querySelector<HTMLElement>('.co-react-bar')!;
  const frame = details.closest('.co-msgs')!.getBoundingClientRect();
  bar.classList.toggle('down', trigger.top - bar.offsetHeight - 8 < frame.top);
}

export function ReactionPills({ message }: { message: Message }) {
  const setReaction = useReaction(message);
  return (
    <div className="co-reactions">
      {message.guest_reaction && (
        <span className="guest" title="Khách thả cảm xúc">
          {message.guest_reaction}
        </span>
      )}
      {message.reaction && (
        <button
          type="button"
          className="shop"
          title="Quán thả cảm xúc · bấm để bỏ"
          aria-label={`Bỏ cảm xúc ${message.reaction} của quán`}
          onClick={() => setReaction(null)}
        >
          {message.reaction}
        </button>
      )}
    </div>
  );
}
