// Channel-service: webhook nhận tin và cảm xúc khách thả từ Meta (Messenger / Instagram) và Zalo, chuyển cho inbox-service xử lý.
import type { FastifyInstance } from 'fastify';
import { query } from '../../db.js';
import { MetaAdapter, metaAccounts, verifyMetaHandshake } from './meta.js';
import { ZaloAdapter } from './zalo.js';
import { applyGuestReaction, processInbound } from '../inbox/index.js';
import type { ChannelAccount } from './types.js';

export async function registerChannelRoutes(app: FastifyInstance) {
  app.get('/api/v1/webhooks/meta', async (req: any, reply) => {
    const challenge = await verifyMetaHandshake(req.query || {});
    if (challenge === null) return reply.code(403).type('text/plain').send('Forbidden');
    return reply.type('text/plain').send(challenge);
  });
  app.post('/api/v1/webhooks/meta', async (req: any, reply) => {
    const accounts = await metaAccounts(req.body);
    if (!accounts.length) return reply.code(404).send({ error: 'No active Meta account for this event' });
    const adapter = new MetaAdapter(req.body?.object === 'instagram' ? 'instagram' : 'messenger');
    for (const account of accounts)
      if (!(await adapter.verify(req, account)))
        return reply.code(401).send({ error: 'Invalid Meta signature' });
    const messages = accounts.flatMap((account) => adapter.parseWebhook(req, account));
    for (const event of messages) await processInbound(event);
    const reactions = accounts.flatMap((account) => adapter.parseReactions(req, account));
    for (const r of reactions) await applyGuestReaction(r);
    return { success: true, processed: messages.length, reactions: reactions.length };
  });
  app.post('/api/v1/webhooks/zalo', async (req: any, reply) => {
    const account = (
      await query<ChannelAccount>(
        `select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from svc_channel.channel_accounts where channel='zalo' and external_account_id=$1 and status='active'`,
        [String(req.body?.oa_id || '')],
      )
    ).rows[0];
    if (!account) return reply.code(404).send({ error: 'No active Zalo OA account for this event' });
    const adapter = new ZaloAdapter();
    if (!adapter.verify(req, account)) return reply.code(401).send({ error: 'Invalid Zalo signature' });
    const events = adapter.parseWebhook(req, account);
    for (const event of events) await processInbound(event);
    const reactions = adapter.parseReactions(req, account);
    for (const r of reactions) await applyGuestReaction(r);
    return { success: true, processed: events.length, reactions: reactions.length };
  });
}
