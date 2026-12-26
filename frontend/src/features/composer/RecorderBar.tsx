import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { formatDuration } from '../../shared/lib/format';
import { IconButton } from '../../shared/ui/Icon';
import type { VoiceRecorder } from './useVoiceRecorder';

const BAR_WIDTH = 3;
const BAR_PITCH = 5;

function drawWave(canvas: HTMLCanvasElement, levels: number[]) {
  const { clientWidth: width, clientHeight: height } = canvas;
  if (!width) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext('2d')!;
  context.scale(scale, scale);
  context.fillStyle = getComputedStyle(canvas).color;
  const bars = levels.slice(-Math.floor(width / BAR_PITCH));
  bars.forEach((level, index) => {
    const barHeight = Math.max(BAR_WIDTH, level * height);
    const x = width - (bars.length - index) * BAR_PITCH;
    context.beginPath();
    context.roundRect(x, (height - barHeight) / 2, BAR_WIDTH, barHeight, BAR_WIDTH / 2);
    context.fill();
  });
}

/** Thanh ghi âm: huỷ · đồng hồ · sóng âm · gửi. Esc để huỷ. */
export function RecorderBar({ recorder, onDone }: { recorder: VoiceRecorder; onDone: () => void }) {
  const { isReady, levels, elapsedMs } = recorder;
  const bar = useRef<HTMLDivElement>(null);
  const wave = useRef<HTMLCanvasElement>(null);

  const cancel = () => {
    recorder.cancel();
    onDone();
  };
  const finish = () => {
    recorder.finish();
    onDone();
  };

  useLayoutEffect(() => drawWave(wave.current!, levels), [levels]);
  useEffect(() => {
    bar.current?.querySelector<HTMLElement>(isReady ? '.co-send' : '.co-rec-cancel')?.focus();
  }, [isReady]);

  const cancelOnEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    cancel();
  });
  useEffect(() => {
    // Nghe ở pha capture để Esc huỷ ghi âm trước khi trang kịp đóng khung chat.
    const listener = (event: KeyboardEvent) => cancelOnEscape(event);
    document.addEventListener('keydown', listener, true);
    return () => document.removeEventListener('keydown', listener, true);
  }, []);

  return (
    <div ref={bar} className="co-rec" role="group" aria-label="Đang ghi âm">
      <IconButton className="co-rec-cancel" icon="trash" label="Huỷ ghi âm (Esc)" onClick={cancel} />
      <i className="co-rec-dot" />
      <span className="co-rec-time">{formatDuration(elapsedMs / 1000)}</span>
      <canvas ref={wave} className="co-rec-wave" aria-hidden="true" />
      <IconButton
        className="co-send"
        icon="send"
        label="Gửi tin nhắn thoại"
        disabled={!isReady}
        onClick={finish}
      />
    </div>
  );
}
