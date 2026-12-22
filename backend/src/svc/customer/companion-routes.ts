// Customer-service (bản khách sạn cũ): API người đi cùng + ảnh giấy tờ. Hiện chưa đăng ký trong server.
import type { FastifyInstance } from 'fastify';
import { getConversationOf } from '../inbox/index.js';
import { deleteCompanionImage, listCompanions, setCompanionType, storeCompanionImage } from './companions.js';
import { getProfile } from './profile.js';

// Staff API for accompanying guests' ID documents (guest #2..#N), same auth as the rest of the inbox.
export async function registerCompanionRoutes(app: FastifyInstance, property: any) {
  const staffToken = process.env.STAFF_TOKEN || (process.env.NODE_ENV === 'production' ? '' : 'demo-staff');
  const staff = (req: any, reply: any) => {
    if (!staffToken || req.headers['x-staff-token'] !== staffToken) {
      reply.code(401).send({ error: 'Unauthorized' });
      return false;
    }
    return true;
  };
  const conv = async (id: string) => getConversationOf(property.id, id);
  const index = (raw: any) => {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 2 || n > 20)
      throw Object.assign(new Error('Khách phải từ số 2 đến 20'), { statusCode: 400 });
    return n;
  };
  const fail = (p: any, e: any) => p.code(e.statusCode || 400).send({ error: e.message });

  app.get('/api/v1/inbox/conversations/:id/companions', async (r: any, p) => {
    if (!staff(r, p)) return;
    const c = await conv(r.params.id);
    if (!c) return p.code(404).send({ error: 'Conversation not found' });
    const profile = await getProfile(c.id);
    return listCompanions(c.id, Number(r.query?.adults) || profile?.adults || 1);
  });
  app.put('/api/v1/inbox/conversations/:id/companions/:idx', async (r: any, p) => {
    if (!staff(r, p)) return;
    const c = await conv(r.params.id);
    if (!c) return p.code(404).send({ error: 'Conversation not found' });
    try {
      await setCompanionType(c.id, property.id, index(r.params.idx), String(r.body?.id_type || ''));
      return { ok: true };
    } catch (e) {
      return fail(p, e);
    }
  });
  app.put('/api/v1/inbox/conversations/:id/companions/:idx/id-image', async (r: any, p) => {
    if (!staff(r, p)) return;
    const c = await conv(r.params.id);
    if (!c) return p.code(404).send({ error: 'Conversation not found' });
    const side = r.query?.side;
    if (side !== 'front' && side !== 'back') return p.code(400).send({ error: 'side must be front or back' });
    try {
      const idx = index(r.params.idx);
      const fileId = await storeCompanionImage({
        propertyId: property.id,
        conversationId: c.id,
        idx,
        side,
        mime: String(r.headers['content-type'] || ''),
        data: Buffer.isBuffer(r.body) ? r.body : Buffer.alloc(0),
      });
      return { idx, side, file_id: fileId };
    } catch (e) {
      return fail(p, e);
    }
  });
  app.delete('/api/v1/inbox/conversations/:id/companions/:idx/id-image', async (r: any, p) => {
    if (!staff(r, p)) return;
    const c = await conv(r.params.id);
    if (!c) return p.code(404).send({ error: 'Conversation not found' });
    const side = r.query?.side;
    if (side !== 'front' && side !== 'back') return p.code(400).send({ error: 'side must be front or back' });
    try {
      await deleteCompanionImage(c.id, property.id, index(r.params.idx), side);
      return { ok: true };
    } catch (e) {
      return fail(p, e);
    }
  });
}
