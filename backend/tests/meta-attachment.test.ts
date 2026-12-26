// Messenger/Instagram: gửi ảnh (bill QR…) kèm lời nhắn → Meta không nhận text + attachment trong một tin.
import { afterEach, describe, expect, it } from 'vitest';
import { MetaAdapter } from '../src/svc/channel/meta.js';

const old = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = old;
});

describe('Meta gửi tệp kèm lời nhắn', () => {
  it('gửi tệp trước, lời nhắn thành tin riêng, mỗi tin chỉ có text hoặc attachment', async () => {
    const bodies: any[] = [];
    globalThis.fetch = (async (_url: any, init: any) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ message_id: 'm' + bodies.length }), { status: 200 });
    }) as any;
    const conversation = {
      external_user_id: 'psid-1',
      channel_account: { access_token: 'token', external_account_id: 'page-1' },
    };
    const res = await new MetaAdapter('messenger').sendAttachment(conversation, {
      url: 'https://example.com/media/qr.png',
      name: 'qr.png',
      mime: 'image/png',
      caption: 'Mời anh quét mã để đặt cọc',
    });
    expect(res).toMatchObject({ status: 'sent', externalMessageId: 'm1' });
    expect(bodies).toHaveLength(2);
    expect(bodies[0].message).toEqual({
      attachment: { type: 'image', payload: { url: 'https://example.com/media/qr.png', is_reusable: true } },
    });
    expect(bodies[1].message).toEqual({ text: 'Mời anh quét mã để đặt cọc' });
  });
});
