import './utils/env.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { initDb, query } from './db.js';
import { registerApiRoutes } from './routes/api.js';
import { registerInboxRoutes } from './routes/inbox.js';
import { MetaAdapter } from './channels/meta.js';
import { ZaloAdapter } from './channels/zalo.js';
import { cancelAllPendingAiReplies, processChannelWebhook } from './channels/pipeline.js';
import { broadcast } from './channels/events.js';
import { findMedia, MEDIA_TYPES } from './services/media.js';
import { renderAgreement } from './templates/agreement.js';
import { escapeHtmlAttr, isSafeSubpath, isUuid } from './utils/security.js';

export async function buildApp(options: { initialize?: boolean; property?: any } = {}): Promise<FastifyInstance> {
  if (options.initialize !== false) {
    await initDb();
  }

  let property = options.property;
  if (!property) {
    property = (await query<any>("select * from public.properties where slug='hostia-demo-homestay' limit 1")).rows[0];
    if (!property) {
      property = (await query<any>('select * from public.properties order by created_at asc limit 1')).rows[0];
    }
  }
  if (!property) {
    throw new Error('No property configured in database');
  }

  const app = Fastify({ logger: false, bodyLimit: 25 * 1024 * 1024 });

  // Preserve rawBody for HMAC webhook verification and support empty JSON bodies.
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body: Buffer, done) => {
    (req as any).rawBody = body;
    if (!body || !body.length) return done(null, {});
    try {
      done(null, JSON.parse(body.toString('utf8')));
    } catch (err: any) {
      done(err, undefined);
    }
  });

  for (const mime of MEDIA_TYPES) {
    app.addContentTypeParser(mime, { parseAs: 'buffer' }, (_req, body: Buffer, done) => {
      done(null, body);
    });
  }

  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, body: string, done) => {
    const params = new URLSearchParams(body);
    const out: Record<string, string> = {};
    for (const [k, v] of params.entries()) out[k] = v;
    done(null, out);
  });

  await registerApiRoutes(app, property);
  await registerInboxRoutes(app, property);

  // Channel Webhooks: Meta (Messenger / Instagram) & Zalo OA
  app.get('/api/v1/webhooks/meta', async (req: any, reply) => {
    const q = req.query || {};
    const mode = q['hub.mode'];
    const token = q['hub.verify_token'];
    const challenge = q['hub.challenge'];
    if (mode !== 'subscribe' || !token) return reply.code(403).send('Forbidden');
    const acc = (
      await query<any>(
        "select id from public.channel_accounts where property_id=$1 and channel in ('messenger','instagram') and verify_token=$2 and status='active' limit 1",
        [property.id, String(token)]
      )
    ).rows[0];
    if (!acc) return reply.code(403).send('Forbidden');
    return reply.type('text/plain').send(String(challenge || ''));
  });

  app.post('/api/v1/webhooks/meta', async (req: any, reply) => {
    const channel = req.body?.object === 'instagram' ? 'instagram' : 'messenger';
    const entryIds = Array.isArray(req.body?.entry) ? req.body.entry.map((e: any) => String(e?.id || '')).filter(Boolean) : [];
    const accounts = (
      await query<any>(
        "select * from public.channel_accounts where property_id=$1 and channel=$2 and status='active'",
        [property.id, channel]
      )
    ).rows;
    const matched = entryIds.length ? accounts.filter((a: any) => entryIds.includes(a.external_account_id)) : accounts;
    if (!matched.length) return reply.code(404).send({ error: 'Channel account not configured' });
    try {
      const outputs = await processChannelWebhook(new MetaAdapter(channel), req, matched);
      return { processed: outputs.length };
    } catch (err: any) {
      if (/signature/i.test(err.message)) return reply.code(401).send({ error: err.message });
      return reply.code(400).send({ error: err.message });
    }
  });

  app.post('/api/v1/webhooks/zalo', async (req: any, reply) => {
    const oaId = String(req.body?.oa_id || '');
    const accounts = (
      await query<any>(
        "select * from public.channel_accounts where property_id=$1 and channel='zalo' and status='active'",
        [property.id]
      )
    ).rows;
    const matched = oaId ? accounts.filter((a: any) => a.external_account_id === oaId) : accounts;
    if (!matched.length) return reply.code(404).send({ error: 'Zalo OA account not configured' });
    try {
      const outputs = await processChannelWebhook(new ZaloAdapter(), req, matched);
      return { processed: outputs.length };
    } catch (err: any) {
      if (/signature/i.test(err.message)) return reply.code(401).send({ error: err.message });
      return reply.code(400).send({ error: err.message });
    }
  });

  // Public media routes
  app.get('/media/payment-cards/:file', async (req: any, reply) => {
    const name = path.basename(String(req.params.file || ''));
    if (!/^[a-zA-Z0-9._-]+$/.test(name)) return reply.code(404).send({ error: 'Not found' });
    const baseDir = path.join(process.cwd(), '.data', 'payment-cards');
    const full = path.join(baseDir, name);
    if (!isSafeSubpath(full, baseDir)) return reply.code(404).send({ error: 'Not found' });
    try {
      const buf = await fs.readFile(full);
      return reply
        .header('content-type', 'image/png')
        .header('x-content-type-options', 'nosniff')
        .send(buf);
    } catch {
      return reply.code(404).send({ error: 'Not found' });
    }
  });

  app.get('/media/:id', async (req: any, reply) => {
    if (!isUuid(req.params.id)) return reply.code(404).send({ error: 'Media not found' });
    const media = await findMedia(req.params.id);
    if (!media) return reply.code(404).send({ error: 'Media not found' });
    const mediaBaseDir = path.join(process.cwd(), '.data', 'media');
    if (!isSafeSubpath(media.storage_path, mediaBaseDir)) return reply.code(404).send({ error: 'Media not found' });
    try {
      const buf = await fs.readFile(media.storage_path);
      const rawName = String(media.original_filename || 'file').replace(/[\r\n"\\]/g, '_');
      const asciiName = rawName.replace(/[^\x20-\x7e]/g, '_') || 'file';
      return reply
        .header('content-type', media.mime || 'application/octet-stream')
        .header('x-content-type-options', 'nosniff')
        .header('content-disposition', `inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(rawName)}`)
        .send(buf);
    } catch {
      return reply.code(404).send({ error: 'Media file missing' });
    }
  });

  // Public booking confirmation slip view & accept
  app.get('/a/:token', async (req: any, reply) => {
    const a = (await query<any>('select * from public.agreements where token=$1', [req.params.token])).rows[0];
    if (!a) return reply.code(404).type('text/html').send('<h1>Không tìm thấy phiếu xác nhận đặt bàn</h1>');
    const html = a.html || renderAgreement({ ...(a.snapshot || {}), status: a.status, accepted_at: a.accepted_at }, a.token);
    return reply.type('text/html; charset=utf-8').send(html);
  });

  app.post('/a/:token/accept', async (req: any, reply) => {
    const a = (await query<any>('select * from public.agreements where token=$1', [req.params.token])).rows[0];
    if (!a) return reply.code(404).type('text/html').send('<h1>Không tìm thấy phiếu xác nhận đặt bàn</h1>');
    const updated = (
      await query<any>("update public.agreements set status='accepted', accepted_at=coalesce(accepted_at,now()) where id=$1 returning *", [a.id])
    ).rows[0];
    broadcast('agreement.updated', {
      conversation_id: updated.conversation_id,
      id: updated.id,
      status: updated.status,
      public_url: '/a/' + updated.token,
      accepted_at: updated.accepted_at,
    });
    const html = renderAgreement({ ...(updated.snapshot || {}), status: 'accepted', accepted_at: updated.accepted_at }, updated.token);
    return reply.type('text/html; charset=utf-8').send(html);
  });

  // Serve index.html with runtime tokens (non-prod auto-fills dev staff token; production requires login) & static assets
  const publicDir = path.join(process.cwd(), 'public');
  app.get('/', async (_req, reply) => {
    const raw = await fs.readFile(path.join(publicDir, 'index.html'), 'utf8');
    const isProd = process.env.NODE_ENV === 'production';
    const staffToken = isProd ? '' : (process.env.STAFF_TOKEN || 'demo-staff');
    const html = raw
      .replace('__DEV_FLAG__', isProd ? '0' : '1')
      .replace('__STAFF_TOKEN__', escapeHtmlAttr(staffToken))
      .replace('__PUBLIC_API_KEY__', escapeHtmlAttr(property.public_api_key || ''));
    return reply.type('text/html; charset=utf-8').send(html);
  });

  await app.register(fastifyStatic, {
    root: publicDir,
    prefix: '/',
    index: false,
  });

  return app;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const host = '0.0.0.0';
  buildApp()
    .then(async (app) => {
      const shutdown = async () => {
        try {
          cancelAllPendingAiReplies();
          await app.close();
          const { closeDb } = await import('./db.js');
          await closeDb();
        } finally {
          process.exit(0);
        }
      };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
      const addr = await app.listen({ port, host });
      console.log(`HostIA ChatOST listening on ${addr}`);
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
