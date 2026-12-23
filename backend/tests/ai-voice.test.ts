import { describe, expect, it } from 'vitest';
import { aiKnowledge, genderSaid } from '../src/svc/ai/agent.js';

describe('xưng hô khi khách tự nói giới tính', () => {
  it('khách nói mình là con gái / con trai hoặc muốn được gọi thế nào', () => {
    expect(genderSaid(['mình là con gái nha'])).toBe('chị');
    expect(genderSaid(['em là nữ ạ'])).toBe('chị');
    expect(genderSaid(['gọi mình là chị được rồi'])).toBe('chị');
    expect(genderSaid(['tui là con trai'])).toBe('anh');
    expect(genderSaid(['minh la nam nhe'])).toBe('anh');
    expect(genderSaid(['gọi t là anh'])).toBe('anh');
  });
  it('tin gần nhất thắng, câu nhắc người khác không tính', () => {
    expect(genderSaid(['mình là con trai', 'à nhầm, mình là con gái'])).toBe('chị');
    expect(genderSaid(['đặt bàn cho em gái mình'])).toBeNull();
    expect(genderSaid(['gọi e ạ'])).toBeNull();
    expect(genderSaid(['cho 2 phần cơm gà'])).toBeNull();
  });
});

describe('giọng trả lời như nhân viên thật (AI-HOC.md)', () => {
  it('có quy tắc giọng tự nhiên, kiến thức quán ăn, emoji thưa', () => {
    const k = aiKnowledge();
    expect(k).toContain('NATURAL VOICE');
    expect(k).toContain('Hiểu khách quán ăn (F&B)');
    expect(k).toContain('Emoji rarely');
    expect(k).toContain('"mình là con gái"');
    expect(k).not.toContain('Use one fitting emoji in most replies');
  });
});

describe('bộ trả lời dự phòng (khi AI chính lỗi / bận)', () => {
  it('chỉ chào mới đáp lời chào; hỏi bot thì trả lời thật; hỏi chay thì hỏi lại bếp', async () => {
    const { mockAgent } = await import('../src/svc/ai/agent.js');
    expect((await mockAgent('shop ơi', {})).content).toContain('em chào');
    expect((await mockAgent('shop ơi phở bò bao nhiêu', {})).content).not.toContain('em chào');
    expect((await mockAgent('Bạn là người thật hay bot vậy?', {})).content).toContain('trả lời tự động');
    expect((await mockAgent('quán có món chay không', {})).content).toContain('hỏi lại bếp');
    expect((await mockAgent('mình là con gái, quán có món chay không', {})).content).toContain('chị');
  });
});

describe('gọi khách như nhân viên thật: không bao giờ "anh/chị"', () => {
  it('chưa biết giới tính → "mình"; tên rõ → anh / chị kèm tên', async () => {
    const { mockAgent, callGuest } = await import('../src/svc/ai/index.js');
    for (const ask of ['shop ơi', 'quán có món chay không', 'đặt bàn', 'cho mình 2 phần'])
      expect((await mockAgent(ask, {})).content, ask).not.toMatch(/anh\/chị/i);
    expect((await mockAgent('đặt bàn', {})).content).toContain('mình');
    expect(callGuest('Nguyễn Thị Lan')).toEqual({ full: 'chị Lan', short: 'chị' });
    expect(callGuest('tuấn')).toEqual({ full: 'anh Tuấn', short: 'anh' });
    expect(callGuest('Minh')).toEqual({ full: 'mình', short: 'mình' });
    expect(callGuest('')).toEqual({ full: 'mình', short: 'mình' });
  });
});
