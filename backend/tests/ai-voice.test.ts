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

describe('không để AI tự khen món bằng điều quán chưa nói', () => {
  it('bỏ "rất được yêu thích", "được nhiều khách chọn", "bán chạy", "phù hợp cho các bé"; câu khác giữ nguyên', async () => {
    const { fixUnverifiedClaims } = await import('../src/svc/ai/index.js');
    expect(
      fixUnverifiedClaims('Dạ quán có Phở bò tái 65.000đ và Mì Ý sốt bò bằm 89.000đ rất được yêu thích ạ.'),
    ).toBe('Dạ quán có Phở bò tái 65.000đ và Mì Ý sốt bò bằm 89.000đ ạ.');
    expect(fixUnverifiedClaims('Dạ phở bò tái 65.000đ được nhiều khách chọn ạ, anh/chị dùng không ạ?')).toBe(
      'Dạ phở bò tái 65.000đ ạ, anh/chị dùng không ạ?',
    );
    expect(
      fixUnverifiedClaims(
        'Dạ quán có khoai tây chiên 39.000đ và cơm gà 59.000đ rất phù hợp cho các bé ạ, anh/chị xem nha.',
      ),
    ).toBe('Dạ quán có khoai tây chiên 39.000đ và cơm gà 59.000đ ạ, anh/chị xem nha.');
    expect(fixUnverifiedClaims('Dạ cà phê sữa đá 35.000đ bán chạy nhất quán ạ')).toBe(
      'Dạ cà phê sữa đá 35.000đ ạ',
    );
    expect(
      fixUnverifiedClaims(
        'Dạ các món trong thực đơn đều được nhiều thực khách yêu thích ạ. Quán có phở bò tái 65.000đ ạ.',
      ),
    ).toBe('Quán có phở bò tái 65.000đ ạ.');
    expect(
      fixUnverifiedClaims('Dạ quán có các món được nhiều thực khách yêu thích như phở bò tái 65.000đ ạ'),
    ).toBe('Dạ quán có các món như phở bò tái 65.000đ ạ');
    for (const ok of ['Dạ phở bò tái 65.000đ ạ, anh/chị dùng mấy tô em ghi nha', 'Dạ em ghi nhận rồi ạ'])
      expect(fixUnverifiedClaims(ok)).toBe(ok);
  });
});

describe('không để AI nói sai giá món', () => {
  it('giá ngay sau tên món sai → sửa về giá thực đơn; giá theo số lượng, tổng tiền thì để nguyên', async () => {
    const { fixMenuPrices } = await import('../src/svc/ai/index.js');
    const menu = [
      { name: 'Phở bò tái', price: 65000 },
      { name: 'Trà đào cam sả', price: 45000 },
      { name: 'Gỏi cuốn tôm thịt (3 cuốn)', price: 45000 },
    ];
    expect(fixMenuPrices('Dạ quán có trà đào cam sả 40.000đ rất mát ạ', menu)).toBe(
      'Dạ quán có trà đào cam sả 45.000đ rất mát ạ',
    );
    expect(fixMenuPrices('Dạ Trà đào 40k ạ, phở bò tái giá 60.000đ', menu)).toBe(
      'Dạ Trà đào 45k ạ, phở bò tái giá 65.000đ',
    );
    // kê giá từng món liền nhau: món nào sai vẫn sửa món đó
    expect(fixMenuPrices('Dạ phở bò tái 65.000đ, trà đào cam sả 40.000đ ạ', menu)).toBe(
      'Dạ phở bò tái 65.000đ, trà đào cam sả 45.000đ ạ',
    );
    expect(fixMenuPrices('Dạ gỏi cuốn tôm thịt 40.000 đ ạ', menu)).toBe('Dạ gỏi cuốn tôm thịt 45.000 đ ạ');
    for (const ok of [
      'Dạ 2 phở bò tái 130.000đ ạ',
      'Dạ 1 trà đào cam sả mang về, tổng tiền là 45.000đ ạ',
      'Dạ phở bò tái 65.000đ ạ',
      'The beef pho is 65,000 VND.',
      // tổng nhiều món: không được đổi thành giá của món đứng cuối câu
      'Dạ 2 phở bò tái, 1 trà đào cam sả tổng 175.000đ ạ',
      'Dạ 1 trà đào cam sả với 1 phở bò tái là 110.000đ ạ',
      'The total for 2 Phở bò tái and 1 Trà đào cam sả is 175.000 VND.',
    ])
      expect(fixMenuPrices(ok, menu)).toBe(ok);
  });
});

describe('khách tự giới thiệu "chị tên …" / "anh tên …"', () => {
  it('nhận ra cách gọi kể cả khi tin còn nói chuyện khác', async () => {
    const { selfTitle } = await import('../src/svc/ai/index.js');
    expect(selfTitle(['chị tên Thảo 0977111222, tối nay 7h đặt bàn 2 người'])).toBe('chị');
    expect(selfTitle(['anh tên Hùng 0903123456'])).toBe('anh');
    expect(selfTitle(['quán tên gì vậy'])).toBeNull();
    const { elderTitle } = await import('../src/svc/ai/agent.js');
    expect(elderTitle(['cô muốn mua cháo cho người bệnh, quán có không con'])).toBe('cô');
    expect(elderTitle(['cho bác 2 phở nha'])).toBe('bác');
    expect(elderTitle(['có đặt bàn được không', 'cô ơi cho em hỏi', 'co lay 2 pho'])).toBeNull();
  });
});
