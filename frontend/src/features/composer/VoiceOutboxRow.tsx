import { formatDuration } from '../../shared/lib/format';
import { Icon } from '../../shared/ui/Icon';
import type { OutgoingVoice } from './useVoiceOutbox';

interface VoiceOutboxRowProps {
  item: OutgoingVoice;
  onRetry: () => void;
  onDiscard: () => void;
}

export function VoiceOutboxRow({ item, onRetry, onDiscard }: VoiceOutboxRowProps) {
  const length = formatDuration(item.seconds);
  return (
    <div className={`co-voice-out${item.isSending ? '' : ' bad'}`} role="status">
      <Icon name="mic" />
      <span>
        {item.isSending ? `Đang gửi tin thoại ${length}…` : `Tin thoại ${length} chưa gửi: ${item.error}`}
      </span>
      {!item.isSending && (
        <>
          <button type="button" className="again" onClick={onRetry}>
            Gửi
          </button>
          <button type="button" onClick={onDiscard}>
            Bỏ
          </button>
        </>
      )}
    </div>
  );
}
