// Channel-service: Zalo OA. Kiểm tra chữ ký webhook, đọc tin đến, gửi tin đi.
import { createHash, timingSafeEqual } from 'node:crypto';
import type { ChannelAccount, ChannelAdapter, NormalizedInbound, NormalizedReaction } from './types.js';
import { NO_TOKEN, noMockSend } from './types.js';

// Mã cảm xúc của Zalo OA (react_icon) ↔ emoji của ChatOS. '/-remove' = bỏ cảm xúc.
const ZALO_ICON: Record<string, string> = {
  '❤️': '/-heart',
  '😆': ':>',
  '😮': ':o',
  '😢': ':-((',
  '😠': ':-h',
  '👍': '/-strong',
};
const ZALO_EMOJI: Record<string, string> = {
  ...Object.fromEntries(Object.entries(ZALO_ICON).map(([e, i]) => [i, e])),
  '--b': '😓',
};

function safeEqual(left: string, right: string) {
  try {
    const a = Buffer.from(left),
      b = Buffer.from(right);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
// TODO: Verify canonicalization with a real OA test event; Zalo's docs specify
// sha256(appId + data + timeStamp + OAsecretKey), but do not fully specify how
// raw JSON whitespace/key ordering is represented in `data`. This implementation
// assumes `data` is the exact raw webhook JSON body.
export function zaloSignature(appId: string, rawBody: string, timestamp: string, secret: string) {
  return createHash('sha256').update(`${appId}${rawBody}${timestamp}${secret}`, 'utf8').digest('hex');
}
export function verifyZaloSignature(headers: any, body: any, rawBody: string, account: ChannelAccount) {
  const header = String(headers?.['x-zevent-signature'] || '')
    .replace(/^(?:mac=|sha256=)/i, '')
    .trim();
  if (!header || !account.app_secret || !body?.app_id || !body?.timestamp) return false;
  return safeEqual(
    zaloSignature(String(body.app_id), rawBody, String(body.timestamp), account.app_secret),
    header,
  );
}
export class ZaloAdapter implements ChannelAdapter {
  readonly channel = 'zalo' as const;
  verify(req: any, account: ChannelAccount) {
    return verifyZaloSignature(req.headers, req.body, String(req.rawBody || ''), account);
  }
  parseWebhook(req: any, account: ChannelAccount): NormalizedInbound[] {
    const body = req.body || {};
    if (
      body.event_name !== 'user_send_text' &&
      body.event_name !== 'user_send_image' &&
      body.event_name !== 'user_send_sticker'
    )
      return [];
    const sender = String(body.sender?.id || body.user_id_by_app || '');
    if (!sender) return [];
    const message = body.message || {};
    const attachments = message.attachments || [];
    return [
      {
        propertyId: account.property_id,
        channel: 'zalo',
        channelAccountId: account.id,
        externalUserId: sender,
        externalMessageId: message.msg_id ? String(message.msg_id) : null,
        text: String(message.text || ''),
        senderName: body.sender?.name || null,
        avatarUrl: body.sender?.avatar || null,
        attachments,
        replyToExternalId: body.quote_msg_id || null,
        createdAt: body.timestamp ? new Date(Number(body.timestamp)) : undefined,
      },
    ];
  }
  async send(conversation: any, text: string) {
    const account = conversation.channel_account as ChannelAccount | undefined;
    if (!account?.access_token) {
      if (noMockSend()) return { status: 'failed' as const, error: NO_TOKEN };
      console.info(`[MOCK zalo] -> ${conversation.external_user_id}: ${text}`);
      return { status: 'sent' as const };
    }
    try {
      const response = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
        method: 'POST',
        headers: { 'content-type': 'application/json', access_token: account.access_token },
        body: JSON.stringify({ recipient: { user_id: conversation.external_user_id }, message: { text } }),
      });
      const data: any = await response.json();
      if (!response.ok || data.error !== 0) throw new Error(data.message || `Zalo HTTP ${response.status}`);
      return { status: 'sent' as const, externalMessageId: data.data?.message_id };
    } catch (error: any) {
      return { status: 'failed' as const, error: error.message };
    }
  }
  async sendImage(conversation: any, imageUrl: string) {
    const account = conversation.channel_account as ChannelAccount | undefined;
    if (!account?.access_token) {
      if (noMockSend()) return { status: 'failed' as const, error: NO_TOKEN };
      console.info(`[MOCK zalo] image -> ${conversation.external_user_id}: ${imageUrl}`);
      return { status: 'sent' as const };
    }
    try {
      const response = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
        method: 'POST',
        headers: { 'content-type': 'application/json', access_token: account.access_token },
        body: JSON.stringify({
          recipient: { user_id: conversation.external_user_id },
          message: {
            attachment: {
              type: 'template',
              payload: { template_type: 'media', elements: [{ media_type: 'image', url: imageUrl }] },
            },
          },
        }),
      });
      const data: any = await response.json();
      if (!response.ok || data.error !== 0) throw new Error(data.message || `Zalo HTTP ${response.status}`);
      return { status: 'sent' as const, externalMessageId: data.data?.message_id };
    } catch (error: any) {
      return { status: 'failed' as const, error: error.message };
    }
  }
  async sendAttachment(
    conversation: any,
    attachment: { url: string; name: string; mime: string; caption?: string },
  ) {
    if (!attachment.mime.startsWith('image/'))
      return { status: 'failed' as const, error: 'Zalo file attachments are unsupported' };
    const image = await this.sendImage(conversation, attachment.url);
    if (image.status === 'failed' || !attachment.caption) return image;
    const text = await this.send(conversation, attachment.caption);
    return text.status === 'sent' ? image : text;
  }
  // Khách thả / bỏ cảm xúc (sự kiện user_reacted_message: phải bật trong mục Webhook của ứng dụng Zalo)
  parseReactions(req: any, account: ChannelAccount): NormalizedReaction[] {
    const body = req.body || {};
    if (body.event_name !== 'user_reacted_message') return [];
    const sender = String(body.sender?.id || body.user_id_by_app || ''),
      icon = String(body.message?.react_icon || ''),
      msgId = String(body.message?.msg_id || '');
    if (!sender || !msgId || !icon) return [];
    const emoji = icon === '/-remove' ? null : ZALO_EMOJI[icon] || icon.slice(0, 16);
    return [
      {
        propertyId: account.property_id,
        channel: 'zalo',
        channelAccountId: account.id,
        externalUserId: sender,
        externalMessageId: msgId,
        emoji,
      },
    ];
  }
  // Quán thả / bỏ cảm xúc lên một tin: Zalo OA chỉ có 6 cảm xúc của ChatOS (thêm 1 loại khác ChatOS không dùng)
  async react(conversation: any, externalMessageId: string, emoji: string | null) {
    const account = conversation.channel_account as ChannelAccount | undefined;
    const icon = emoji ? ZALO_ICON[emoji] : '/-remove';
    if (!icon) return { ok: false, error: 'Zalo không có cảm xúc ' + emoji + '.' };
    if (!account?.access_token) {
      if (noMockSend()) return { ok: false, error: NO_TOKEN };
      console.info(`[MOCK zalo] react ${icon} -> ${externalMessageId}`);
      return { ok: true };
    }
    try {
      const response = await fetch('https://openapi.zalo.me/v2.0/oa/message', {
        method: 'POST',
        headers: { 'content-type': 'application/json', access_token: account.access_token },
        body: JSON.stringify({
          recipient: { user_id: conversation.external_user_id },
          sender_action: { react_icon: icon, react_message_id: externalMessageId },
        }),
      });
      const data: any = await response.json();
      if (!response.ok || data.error !== 0) throw new Error(data.message || `Zalo HTTP ${response.status}`);
      return { ok: true };
    } catch (error: any) {
      return { ok: false, error: error.message };
    }
  }
}
