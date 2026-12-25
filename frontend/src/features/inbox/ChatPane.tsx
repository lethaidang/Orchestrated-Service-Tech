import { useQuery } from '@tanstack/react-query';
import { useState, type DragEvent } from 'react';
import { Composer } from '../composer/Composer';
import { ChatHeader } from '../messages/ChatHeader';
import { MessageList } from '../messages/MessageList';
import { useInbox } from './InboxContext';
import { conversationsQuery } from './queries';

interface ChatPaneProps {
  conversationId: string;
  hidden: boolean;
  onBack: () => void;
}

const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files');

export function ChatPane({ conversationId, hidden, onBack }: ChatPaneProps) {
  const { composer } = useInbox();
  const { data: conversations } = useQuery(conversationsQuery);
  const conversation = conversations?.find((row) => row.id === conversationId);
  const [isDropTarget, setIsDropTarget] = useState(false);

  const allowDrop = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setIsDropTarget(true);
  };
  const drop = (event: DragEvent) => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    setIsDropTarget(false);
    composer.current?.addFiles([...event.dataTransfer.files]);
  };

  return (
    <div
      className={`co-conv${isDropTarget ? ' drop' : ''}`}
      hidden={hidden}
      onDragOver={allowDrop}
      onDragLeave={(event) => event.target === event.currentTarget && setIsDropTarget(false)}
      onDrop={drop}
    >
      {conversation && (
        <>
          <ChatHeader conversation={conversation} onBack={onBack} />
          <MessageList key={conversation.id} conversation={conversation} />
        </>
      )}
      {/* Luôn giữ ô soạn: chữ đang gõ và tệp chờ gửi không mất khi đổi chat. */}
      <Composer ref={composer} conversation={conversation} />
    </div>
  );
}
