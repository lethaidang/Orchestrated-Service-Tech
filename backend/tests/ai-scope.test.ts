// Quy tắc chủ quán: AI chỉ trả lời về quán (món, thực đơn, đặt bàn, lên món, giao hàng); câu ngoài lề thì xin phép không trả lời.
import { describe, expect, it } from 'vitest';
import { aiKnowledge, decline, DECLINE, mockAgent, offTopic, providerAgent } from '../src/svc/ai/agent.js';

const OFF = [
  'Hôm nay mưa buồn quá',
  'bạn có người yêu chưa',
  'giải giúp mình bài toán này: 2x + 3 = 7',
  'viết code python sắp xếp mảng',
  'tin tức hôm nay có gì',
  'giá vàng hôm nay bao nhiêu',
  'kể chuyện cười đi',
  'dịch giúp câu này sang tiếng Anh',
  'tell me a joke',
  "what's the weather today",
];
const SHOP = [
  'Trời mưa quán có giao không',
  'phở bò bao nhiêu tiền',
  'tối nay 7h còn bàn cho 4 người ko',
  'quán mở cửa mấy giờ',
  'cho mình 2 cà phê sữa đá mang về',
  'ship qua quận 7 được không',
  'xin chào',
  'cảm ơn shop',
];

describe('AI chỉ trả lời chuyện của quán', () => {
  it('nhận ra câu ngoài lề; câu có nhắc tới quán / món / đặt bàn / giao hàng thì không chặn', () => {
    for (const q of OFF) expect(offTopic(q), q).toBe(true);
    for (const q of SHOP) expect(offTopic(q), q).toBe(false);
  });

  it('bộ trả lời dự phòng: câu ngoài lề → xin phép không trả lời, không báo nhân viên', async () => {
    const r = await mockAgent('Hôm nay mưa buồn quá', {});
    expect(r.content).toBe(DECLINE.vi);
    expect(r.action).toEqual({ type: 'NONE' });
    expect((await mockAgent('Can you tell me a joke please?', {})).content).toBe(DECLINE.en);
  });

  it('AI thật (Gemini / Claude / OpenAI): câu ngoài lề trả lời ngay, không tốn lượt gọi AI', async () => {
    const r = await providerAgent('giải giúp mình bài tập toán', { property: { id: 'x' } });
    expect(r.content).toBe(DECLINE.vi);
    expect(DECLINE.vi).toContain('món ăn, đặt món, giao hàng và đặt bàn');
  });

  it('từ chối luôn xin lỗi; cùng khách hỏi lạc đề nhiều lần thì đổi câu, không lặp y hệt', () => {
    const id = 'conv-' + Math.random();
    const vi = [0, 1, 2, 3].map(() => decline('vi', id));
    for (const t of vi) expect(t).toMatch(/^Dạ em xin lỗi/);
    expect(new Set(vi.slice(0, 3)).size).toBe(3);
    expect(vi[1]).not.toBe(vi[0]);
    expect(vi[3]).toBe(vi[0]); // xoay vòng
    for (const l of ['en', 'ko', 'zh', 'ja']) expect(decline(l, id + l)).toBe(DECLINE[l]);
    expect(decline('en', id + 'x2') + decline('en', id + 'x2')).toMatch(/^Sorry.*Sorry/);
  });

  it('lời dặn AI (AI-HOC.md) có quy tắc phạm vi, bỏ ví dụ tán gẫu cũ', () => {
    const k = aiKnowledge();
    expect(k).toContain('SCOPE (shop owner');
    expect(k).toContain('EVERY OTHER TOPIC');
    expect(k).not.toContain('chỉ biết yêu công việc');
    expect(k).not.toContain('nghe anh/chị tâm sự');
  });
});
