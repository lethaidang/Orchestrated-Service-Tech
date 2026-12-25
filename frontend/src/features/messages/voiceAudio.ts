let current: HTMLAudioElement | null = null;

/** Mỗi lúc chỉ nghe một tin thoại. */
export async function playExclusively(audio: HTMLAudioElement) {
  if (current !== audio) current?.pause();
  current = audio;
  await audio.play();
}

/** Dừng tin đang nghe, ví dụ trước khi ghi âm để micro không thu lại. */
export const pauseVoice = () => current?.pause();

/** Nạp cả tệp vào audio (máy chủ không trả từng đoạn nên chỉ vậy mới tua được). Trả về độ dài tính bằng giây. */
export function loadAudio(audio: HTMLAudioElement, objectUrl: string) {
  return new Promise<number>((resolve, reject) => {
    audio.addEventListener('error', () => reject(new Error('trình duyệt không đọc được tệp này')), {
      once: true,
    });
    audio.addEventListener(
      'loadedmetadata',
      () => {
        if (Number.isFinite(audio.duration)) return resolve(audio.duration);
        // Tệp ghi từ Chrome không ghi độ dài: nhảy tới cuối để trình duyệt tự tính, rồi về đầu.
        const rewind = () => {
          if (!Number.isFinite(audio.duration)) return;
          audio.removeEventListener('durationchange', rewind);
          audio.addEventListener('seeked', () => resolve(audio.duration), { once: true });
          audio.currentTime = 0;
        };
        audio.addEventListener('durationchange', rewind);
        audio.currentTime = 1e7;
      },
      { once: true },
    );
    audio.src = objectUrl;
  });
}

/** Độ lớn từng đoạn (0 đến 1) để vẽ sóng âm. Trả mảng rỗng khi trình duyệt không giải mã được. */
export async function readPeaks(blob: Blob, count: number) {
  try {
    const context = new OfflineAudioContext(1, 1, 8000);
    const samples = (await context.decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
    const step = Math.floor(samples.length / count);
    const levels = Array.from({ length: count }, (_, index) => {
      const part = samples.subarray(index * step, (index + 1) * step);
      const energy = part.reduce((sum, sample) => sum + sample * sample, 0);
      return Math.sqrt(energy / (step || 1));
    });
    const loudest = Math.max(...levels);
    return loudest > 0 ? levels.map((level) => level / loudest) : [];
  } catch {
    return [];
  }
}
