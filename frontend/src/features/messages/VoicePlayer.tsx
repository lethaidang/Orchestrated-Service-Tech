import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../shared/lib/errors';
import { formatDuration } from '../../shared/lib/format';
import { IconButton } from '../../shared/ui/Icon';
import { useInbox } from '../inbox/InboxContext';
import { loadAudio, playExclusively, readPeaks } from './voiceAudio';

const BAR_COUNT = 32;
const BARS = Array.from({ length: BAR_COUNT }, (_, index) => index);
const MIN_BAR_PERCENT = 12;
const SEEK_STEPS = 1000;

/** Tên tệp ghi từ ChatOS có sẵn số giây ("…-12s.webm"), hiện được độ dài trước khi tải. */
const secondsFromName = (name = '') => Number(/-(\d+)s\.\w+$/.exec(name)?.[1] ?? 0);

export function VoicePlayer({ url, name }: { url: string; name?: string }) {
  const { status, composer } = useInbox();
  const [audio] = useState(() => new Audio());
  const node = useRef<HTMLDivElement>(null);
  const loading = useRef<Promise<void> | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(() => secondsFromName(name));
  const [peaks, setPeaks] = useState<number[]>([]);
  const progress = duration ? Math.min(1, position / duration) : 0;

  const load = () => {
    loading.current ??= fetchVoice().catch((error) => {
      loading.current = null; // lần bấm sau tải lại
      throw error;
    });
    return loading.current;
  };
  const fetchVoice = async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('không tải được tệp');
    const blob = await response.blob();
    const seconds = await loadAudio(audio, URL.createObjectURL(blob));
    if (seconds > 0) setDuration(seconds);
    setPeaks(await readPeaks(blob, BAR_COUNT));
  };

  useEffect(() => {
    // Chỉ tải khi tin cuộn vào màn hình.
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      load().catch(() => undefined); // lỗi sẽ báo khi nhân viên bấm nghe
    });
    observer.observe(node.current!);
    return () => {
      observer.disconnect();
      audio.pause();
      URL.revokeObjectURL(audio.src);
      audio.removeAttribute('src');
      loading.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mỗi tệp chỉ nạp một lần
  }, [audio, url]);

  useEffect(() => {
    const listeners = new AbortController();
    const listen = (type: string, handler: () => void) =>
      audio.addEventListener(type, handler, { signal: listeners.signal });
    listen('play', () => setIsPlaying(true));
    listen('pause', () => setIsPlaying(false));
    listen('timeupdate', () => !audio.paused && setPosition(audio.currentTime));
    listen('ended', () => {
      setIsPlaying(false);
      audio.currentTime = 0;
      setPosition(0);
    });
    return () => listeners.abort();
  }, [audio]);

  const reportError = (error: unknown) => {
    const wasInterrupted = error instanceof DOMException && error.name === 'AbortError';
    if (!wasInterrupted) status.flash(`Không nghe được tin thoại: ${errorMessage(error)}`);
  };
  const togglePlay = async () => {
    if (!audio.paused) return audio.pause();
    if (composer.current?.isRecording()) return;
    setIsPreparing(true);
    try {
      await load();
      if (node.current && !composer.current?.isRecording()) await playExclusively(audio);
    } catch (error) {
      reportError(error);
    } finally {
      setIsPreparing(false);
    }
  };
  const seek = async (ratio: number) => {
    try {
      await load();
      audio.currentTime = ratio * audio.duration;
      setPosition(audio.currentTime);
    } catch (error) {
      reportError(error);
    }
  };

  return (
    <div ref={node} className={`co-voice${isPlaying ? ' on' : ''}`}>
      <IconButton
        className="co-voice-btn"
        icon={isPlaying ? 'pause' : 'play'}
        label={isPlaying ? 'Tạm dừng' : 'Nghe tin nhắn thoại'}
        disabled={isPreparing}
        onClick={togglePlay}
      />
      <div className="co-voice-track">
        {BARS.map((index) => (
          <i
            key={index}
            className={progress > 0 && index < progress * BAR_COUNT ? 'on' : ''}
            style={peaks.length ? { height: `${Math.max(MIN_BAR_PERCENT, peaks[index] * 100)}%` } : undefined}
          />
        ))}
        <input
          type="range"
          min={0}
          max={SEEK_STEPS}
          step={1}
          value={Math.round(progress * SEEK_STEPS)}
          aria-label="Tua tin nhắn thoại"
          aria-valuetext={`${formatDuration(position)} trên ${formatDuration(duration)}`}
          onChange={(event) => seek(Number(event.target.value) / SEEK_STEPS)}
        />
      </div>
      <span className="co-voice-time">
        {position > 0 && `${formatDuration(position)} / `}
        {duration ? formatDuration(duration) : '–:––'}
      </span>
    </div>
  );
}
