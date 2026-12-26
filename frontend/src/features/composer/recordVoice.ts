import { errorMessage } from '../../shared/lib/errors';
import { prefersReducedMotion } from '../../shared/lib/media';

const MIN_MS = 1000;
const MAX_MS = 5 * 60 * 1000;
const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];

export interface VoiceRecording {
  blob: Blob;
  seconds: number;
  /** Micro bị rút hoặc bị thu quyền giữa chừng. */
  wasInterrupted: boolean;
}

interface RecordVoiceHandlers {
  onReady: () => void;
  onLevel: (level: number, elapsedMs: number) => void;
  onRecorded: (recording: VoiceRecording) => void;
  onError: (message: string) => void;
  /** Luôn gọi đúng một lần khi kết thúc, dù gửi, huỷ hay lỗi. */
  onEnd: () => void;
}

export interface VoiceSession {
  finish: () => void;
  cancel: () => void;
}

function microphoneErrorMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError')
    return 'Trình duyệt đang chặn micro. Bấm vào ổ khoá cạnh thanh địa chỉ để mở.';
  if (name === 'NotFoundError') return 'Không tìm thấy micro trên máy này.';
  return `Không mở được micro: ${errorMessage(error)}`;
}

/** Đo âm lượng để vẽ sóng. Trình duyệt không đo được thì vẫn ghi bình thường. */
function createLevelMeter(stream: MediaStream) {
  try {
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    const samples = new Float32Array(analyser.fftSize);
    context.createMediaStreamSource(stream).connect(analyser);
    return {
      read() {
        analyser.getFloatTimeDomainData(samples);
        const energy = samples.reduce((sum, sample) => sum + sample * sample, 0);
        return Math.min(1, Math.sqrt(energy / samples.length) * 5);
      },
      close: () => void context.close().catch(() => undefined),
    };
  } catch {
    return { read: () => 0, close: () => undefined };
  }
}

export function recordVoice(handlers: RecordVoiceHandlers): VoiceSession {
  const chunks: Blob[] = [];
  let recorder: MediaRecorder | undefined;
  let cleanUp = () => {};
  let startedAt = 0;
  let stoppedAt = 0;
  let hasEnded = false;

  // Mọi đường thoát đều qua đây: tắt micro, đồng hồ, bộ đo âm lượng.
  const end = () => {
    if (hasEnded) return;
    hasEnded = true;
    cleanUp();
    handlers.onEnd();
  };

  const handleStop = () => {
    if (hasEnded) return; // đã huỷ
    const wasInterrupted = !stoppedAt; // dừng mà không ai bấm
    const elapsed = (stoppedAt || Date.now()) - startedAt;
    end();
    if (elapsed < MIN_MS || !chunks.length)
      return handlers.onError(
        wasInterrupted ? 'Micro bị ngắt, chưa ghi được gì.' : 'Bản ghi ngắn hơn 1 giây nên chưa gửi.',
      );
    handlers.onRecorded({
      blob: new Blob(chunks, { type: recorder!.mimeType || 'audio/webm' }),
      seconds: Math.round(elapsed / 1000),
      wasInterrupted,
    });
  };

  const finish = () => {
    if (!recorder || stoppedAt) return;
    stoppedAt = Date.now();
    recorder.stop();
  };

  const start = async () => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (!hasEnded) handlers.onError(microphoneErrorMessage(error));
      return end();
    }
    const releaseMicrophone = () => stream.getTracks().forEach((track) => track.stop());
    if (hasEnded) return releaseMicrophone(); // đã huỷ trong lúc chờ cấp quyền

    cleanUp = releaseMicrophone;
    try {
      const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.ondataavailable = ({ data }) => data.size && chunks.push(data);
      recorder.onstop = handleStop;
      recorder.start();
    } catch (error) {
      end();
      return handlers.onError(`Không ghi âm được: ${errorMessage(error)}`);
    }

    startedAt = Date.now();
    const meter = createLevelMeter(stream);
    const timer = setInterval(
      () => {
        const elapsed = Date.now() - startedAt;
        handlers.onLevel(meter.read(), elapsed);
        if (elapsed >= MAX_MS) finish();
      },
      prefersReducedMotion() ? 500 : 80,
    );
    cleanUp = () => {
      clearInterval(timer);
      meter.close();
      if (recorder!.state !== 'inactive') recorder!.stop();
      releaseMicrophone();
    };
    handlers.onReady();
  };

  void start();
  return { finish, cancel: end };
}
