import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { ChannelAccount, ChannelAdapter, NormalizedInbound, OutboundResult } from './types.js';

export function metaSignature(rawBody: string | Buffer, appSecret: string): string {
  return createHmac('sha256', appSecret).update(rawBody).digest('hex');
}

export class MetaAdapter implements ChannelAdapter {
  constructor(public channel: 'messenger' | 'instagram') {}

  verify(req: any, account: ChannelAccount): boolean {
    if (!account.app_secret) return false;
    const header = String(req.headers?.['x-hub-signature-256'] || '');
    if (!header.startsWith('sha256=')) return false;
    const raw = req.rawBody ?? (typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));
    const expected = Buffer.from('sha256=' + metaSignature(raw, account.app_secret));
    const provided = Buffer.from(header);
    return expected.length === provided.length && timingSafeEqual(expected, provided);
  }

  parseWebhook(req: any, account: ChannelAccount): NormalizedInbound[] {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const expectedObject = this.channel === 'instagram' ? 'instagram' : 'page';
    if (body.object && body.object !== expectedObject) return [];
    const out: NormalizedInbound[] = [];
    for (const entry of body.entry || []) {
      if (String(entry.id || '') !== String(account.external_account_id)) continue;
      for (const m of entry.messaging || []) {
        const msg = m.message;
        if (!msg || msg.is_echo) continue;
        const senderId = String(m.sender?.id || '');
        if (!senderId) continue;
        out.push({
          propertyId: account.property_id,
          channel: this.channel,
          channelAccountId: account.id,
          externalUserId: senderId,
          externalMessageId: msg.mid ? String(msg.mid) : null,
          text: String(msg.text || ''),
          senderName: null,
          avatarUrl: null,
          attachments: (msg.attachments || []).map((a: any) => ({ type: a.type, url: a.payload?.url })),
          createdAt: m.timestamp ? new Date(Number(m.timestamp)) : new Date(),
        });
      }
    }
    return out;
  }

  async send(conversation: any, text: string): Promise<OutboundResult> {
    const account = conversation.channel_account as ChannelAccount | undefined;
    if (!account?.access_token) {
      return { status: 'sent', externalMessageId: `meta-demo-${randomUUID()}` };
    }
    try {
      const version = process.env.META_GRAPH_VERSION || 'v21.0';
      const host = this.channel === 'instagram' && process.env.INSTAGRAM_API_HOST
        ? process.env.INSTAGRAM_API_HOST
        : 'https://graph.facebook.com';
      const url = `${host}/${version}/me/messages?access_token=${encodeURIComponent(account.access_token)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: conversation.external_user_id },
          message: { text },
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) return { status: 'failed', error: json.error?.message || res.statusText };
      return { status: 'sent', externalMessageId: json.message_id || null };
    } catch (e: any) {
      return { status: 'failed', error: e.message };
    }
  }
}
