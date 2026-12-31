// Kho tri thức F&B của app Dify (docs/dify/tri-thuc*.md) cho ChatGPT / Gemini trên web: mỗi tin của khách chỉ lấy
// vài mục sát nhất gửi kèm. Gửi cả kho thì mỗi câu quá dài, chạm giới hạn token mỗi phút của ChatGPT.
import { readFileSync } from 'node:fs';
import { expandShort } from './extract.js';

const FILES = ['tri-thuc.md', 'tri-thuc-fnb.md'];
const MAX_SAMPLES = 6;
// Viết cho lúc Dify chưa nối với quán; bot web tra đơn, kiểm tra bàn, giữ bàn thật được nên không học theo.
const SKIP = [
  'Đặt bàn',
  'Hỏi đơn tới đâu rồi',
  'Ngồi trong nhà, ngoài trời, gần cửa sổ',
  'English: delivery and table',
];
const COMMON = new Set(
  'da a em anh chi minh ban quan shop oi nha nhe thi la va cho co khong duoc nay do voi cua de roi the to i you is the and do'.split(
    ' ',
  ),
);

// Từ đơn và cặp từ liền nhau: tiếng Việt không dấu thì cặp từ ("doi gio") mới rõ nghĩa.
const terms = (text: string) => {
  const words = expandShort(text).match(/[a-z0-9]+/g) || [];
  return new Set([
    ...words.filter((word) => word.length > 1 && !COMMON.has(word)),
    ...words.slice(1).map((word, i) => words[i] + ' ' + word),
  ]);
};

let loaded: { title: string; text: string; terms: Set<string>; titleTerms: Set<string> }[] | undefined;
const samples = () =>
  (loaded ??= FILES.flatMap((file) =>
    readFileSync(new URL('../../../../docs/dify/' + file, import.meta.url), 'utf8')
      .replace(/\r/g, '')
      .split(/^### /m)
      .slice(1)
      .map((section) => {
        const title = section.split('\n')[0]!.trim();
        return { title, text: section.trim(), terms: terms(section), titleTerms: terms(title) };
      }),
  ).filter((sample) => !SKIP.includes(sample.title)));

export function samplesFor(message: string) {
  const all = samples();
  const asked = [...terms(message)].map((term) => ({
    term,
    // từ càng ít mục có thì càng nói lên ý khách
    weight: Math.log(all.length / (all.filter((sample) => sample.terms.has(term)).length || all.length)),
  }));
  const scored = all
    .map((sample) => ({
      sample,
      score: asked.reduce(
        (sum, { term, weight }) =>
          sum + (sample.terms.has(term) ? weight : 0) + (sample.titleTerms.has(term) ? weight : 0),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0]?.score || 0;
  return scored
    .filter(({ score }) => score >= 3 && score >= best * 0.35)
    .slice(0, MAX_SAMPLES)
    .map(({ sample }) => sample);
}
