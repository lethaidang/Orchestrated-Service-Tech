import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { ActionMenu } from '../../shared/ui/ActionMenu';
import { useInbox } from '../inbox/InboxContext';
import { CHANNELS } from '../inbox/labels';
import { messagePath } from '../inbox/queries';
import type { Conversation, Message } from '../inbox/types';

export function MessageMenu({ message, conversation }: { message: Message; conversation: Conversation }) {
  const { data, status, composer } = useInbox();
  const canChange = (message.role === 'staff' || message.role === 'ai') && !message.recalled_at;
  // Tin đã sang Messenger, Zalo… thì ChatOS không với tới được nữa.
  const lockedReason =
    conversation.channel !== 'web' && conversation.channel_account_id
      ? `Tin đã gửi qua ${CHANNELS[conversation.channel]?.label ?? conversation.channel} không thu hồi hoặc sửa được từ ChatOS`
      : '';
  const editLockedReason =
    lockedReason || (message.attachments?.length ? 'Không sửa được tin có ảnh hoặc tệp' : '');

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch (error) {
      status.show(`Không thực hiện được thao tác: ${errorMessage(error)}`);
    }
  };
  const recall = () => {
    if (!window.confirm('Thu hồi tin nhắn này? Khách sẽ không xem được nữa.')) return;
    void run(async () =>
      data.upsertMessage(await api<Message>(`${messagePath(message.id)}/recall`, { method: 'POST' })),
    );
  };
  const remove = () => {
    if (!window.confirm('Xoá tin nhắn này ở phía bạn? Khách vẫn thấy tin.')) return;
    void run(async () => {
      await api(messagePath(message.id), { method: 'DELETE' });
      data.removeMessage(conversation.id, message.id);
      composer.current?.cancelEdit(message.id);
    });
  };

  return (
    <ActionMenu
      className="co-msg-menu"
      trigger="⋯"
      label="Thao tác với tin nhắn"
      title="Thao tác"
      onOpen={placeMenu}
    >
      <div className="co-menu">
        {canChange && (
          <>
            <button
              type="button"
              disabled={Boolean(lockedReason)}
              title={lockedReason || undefined}
              onClick={recall}
            >
              Thu hồi tin nhắn
            </button>
            <button
              type="button"
              disabled={Boolean(editLockedReason)}
              title={editLockedReason || undefined}
              onClick={() => composer.current?.startEdit(message)}
            >
              Chỉnh sửa tin nhắn
            </button>
            {lockedReason && <small className="co-menu-note">{lockedReason}.</small>}
          </>
        )}
        <button type="button" className="danger" onClick={remove}>
          Xoá phía bạn
        </button>
      </div>
    </ActionMenu>
  );
}

/** Mở menu về phía còn chỗ để không bị khung tin nhắn cắt mất. */
function placeMenu(details: HTMLDetailsElement) {
  const trigger = details.querySelector('summary')!.getBoundingClientRect();
  const menu = details.querySelector<HTMLElement>('.co-menu')!;
  const frame = details.closest('.co-msgs')!.getBoundingClientRect();
  menu.classList.toggle('to-right', trigger.left + menu.offsetWidth < frame.right);
  menu.classList.toggle(
    'up',
    trigger.bottom + menu.offsetHeight + 8 > frame.bottom && trigger.top - menu.offsetHeight > frame.top,
  );
}
