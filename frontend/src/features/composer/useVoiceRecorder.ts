import { useEffect, useRef, useState } from 'react';
import { pauseVoice } from '../messages/voiceAudio';
import { recordVoice, type VoiceRecording, type VoiceSession } from './recordVoice';

const MAX_LEVELS = 400;

export const isRecordingSupported = Boolean(window.MediaRecorder && navigator.mediaDevices);

interface VoiceRecorderOptions {
  onRecorded: (conversationId: string, recording: VoiceRecording) => void;
  onError: (message: string) => void;
}

export function useVoiceRecorder({ onRecorded, onError }: VoiceRecorderOptions) {
  const session = useRef<VoiceSession | null>(null);
  const [state, setState] = useState<'idle' | 'opening' | 'recording'>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);

  useEffect(() => () => session.current?.cancel(), []);

  return {
    isActive: state !== 'idle',
    /** false trong lúc trình duyệt còn hỏi quyền dùng micro. */
    isReady: state === 'recording',
    elapsedMs,
    levels,
    start(conversationId: string) {
      if (session.current) return;
      pauseVoice();
      setState('opening');
      setElapsedMs(0);
      setLevels([]);
      session.current = recordVoice({
        onReady: () => setState('recording'),
        onLevel(level, elapsed) {
          setElapsedMs(elapsed);
          setLevels((current) => [...current.slice(1 - MAX_LEVELS), level]);
        },
        onRecorded: (recording) => onRecorded(conversationId, recording),
        onError,
        onEnd() {
          session.current = null;
          setState('idle');
        },
      });
    },
    finish: () => session.current?.finish(),
    cancel: () => session.current?.cancel(),
  };
}

export type VoiceRecorder = ReturnType<typeof useVoiceRecorder>;
