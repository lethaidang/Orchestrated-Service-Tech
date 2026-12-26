// Xác minh webhook Meta: một bản ghi verify_token giải mã lỗi không được làm hỏng xác minh của các quán khác.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, initDb, query } from '../src/db.js';
import { verifyMetaHandshake } from '../src/svc/channel/meta.js';
import { runWithTenantContext } from '../src/shared/request-context.js';

beforeAll(async () => {
  await initDb({ memory: true });
});
afterAll(async () => {
  await closeDb();
});

describe('verifyMetaHandshake', () => {
  it('bỏ qua bản ghi hỏng, vẫn xác minh được bản ghi đúng', async () => {
    await runWithTenantContext({ source: 'system' }, async () => {
      const propertyId = (await query<any>('select id from svc_shop.properties limit 1')).rows[0].id;
      for (const [id, token] of [
        ['page-broken', 'enc:v1:hong:hong:hong'],
        ['page-ok', 'verify-ok'],
      ])
        await query(
          `insert into svc_channel.channel_accounts(property_id,channel,external_account_id,display_name,verify_token)
           values($1,'messenger',$2,$2,$3)`,
          [propertyId, id, token],
        );
      const params = { 'hub.mode': 'subscribe', 'hub.verify_token': 'verify-ok', 'hub.challenge': '42' };
      expect(await verifyMetaHandshake(params)).toBe('42');
      expect(await verifyMetaHandshake({ ...params, 'hub.verify_token': 'sai' })).toBeNull();
    });
  });
});
