import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import type { ChannelAccount, ChannelAdapter, NormalizedInbound, OutboundResult } from './types.js';

export function zaloSignature(appId: string, rawBody: string | Buffer, timestamp: string, appSecret: string): string {
  return createHash('sha256')
    .update(`${appId}${typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8')}${timestamp}${appSecret}`)
    .digest('hex');
}

export function verifyZaloSignature(headers: Record<string, any>, body: any, rawBody: string | Buffer, account: ChannelAccount): boolean {
  if (!account.app_secret) return false;
  const sig = String(headers?.['x-zevent-signature'] || '').replace(/^mac=/, '');
  if (!sig) return false;
  const appId = String(body?.app_id || '');
  const timestamp = String(body?.timestamp || '');
  const expected = zaloSignature(appId, rawBody, timestamp, account.app_secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export class ZaloAdapter implements ChannelAdapter {
  verify(req: any, account: ChannelAccount): boolean {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const raw = req.rawBody ?? (typeof req.body === 'string' ? req.body : JSON.stringify(body));
    return verifyZaloSignature(req.headers || {}, body, raw, account);
  }

  parseWebhook(req: any, account: ChannelAccount): NormalizedInbound[] {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    if (String(body.oa_id || '') !== String(account.external_account_id)) return [];
    if (!['user_send_text', 'user_send_image'].includes(String(body.event_name || ''))) return [];
    const senderId = String(body.sender?.id || '');
    if (!senderId) return [];
    return [
      {
        propertyId: account.property_id,
        channel: 'zalo',
        channelAccountId: account.id,
        externalUserId: senderId,
        externalMessageId: body.message?.msg_id ? String(body.message.msg_id) : null,
        text: String(body.message?.text || ''),
        senderName: body.sender?.name ? String(body.sender.name) : null,
        avatarUrl: null,
        attachments: (body.message?.attachments || []).map((a: any) => ({ type: a.type, url: a.payload?.url })),
        createdAt: body.timestamp ? new Date(Number(body.timestamp)) : new Date(),
      },
    ];
  }

  async send(conversation: any, text: string): Promise<OutboundResult> {
    const account = conversation.channel_account as ChannelAccount | undefined;
    if (!account?.access_token) {
      return { status: 'sent', externalMessageId: `zalo-demo-${randomUUID()}` };
    }
    try {
      const res = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
        method: 'POST',
        headers: { 'content-type': 'application/json', access_token: account.access_token },
        body: JSON.stringify({
          recipient: { user_id: conversation.external_user_id },
          message: { text },
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || (json.error && json.error !== 0)) return { status: 'failed', error: json.message || res.statusText };
      return { status: 'sent', externalMessageId: json.data?.message_id || null };
    } catch (e: any) {
      return { status: 'failed', error: e.message };
    }
  }
}
