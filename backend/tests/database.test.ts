import { beforeAll, afterAll, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite/vector';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs/promises';
let db: PGlite;
const query = (sql: string, params: any[] = []) => (db as any).query(sql, params);
beforeAll(async () => {
  db = new PGlite({ extensions: { vector, btree_gist, pgcrypto } });
  await db.exec(
    'create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$ select null::uuid $$; create role authenticated;',
  );
  for (const f of (await fs.readdir('backend/supabase/migrations')).sort())
    await db.exec(await fs.readFile(`backend/supabase/migrations/${f}`, 'utf8'));
  await db.exec(await fs.readFile('backend/supabase/seed.sql', 'utf8'));
});
afterAll(async () => db.close());
const property = '10000000-0000-4000-8000-000000000001',
  roomType = '20000000-0000-4000-8000-000000000001',
  room = '30000000-0000-4000-8000-000000000001';
async function reservation(
  code: string,
  status = 'confirmed',
  ci = '2030-01-10',
  co = '2030-01-12',
  discount = 0,
  subtotal = 200000,
) {
  const id = crypto.randomUUID();
  await query(
    `insert into public.reservations(id,property_id,code,source,status,check_in,check_out,adults,subtotal,discount,total,hold_expires_at) values($1,$2,$3,'staff',$4,$5,$6,2,$7,$8,$7::bigint-$8::bigint,case when $4='pending_payment' then now()-interval '1 minute' else null end)`,
    [id, property, code, status, ci, co, subtotal, discount],
  );
  return id;
}
it('rejects overlapping inventory while allowing back-to-back dates', async () => {
  const a = await reservation('T-OVERLAP-A');
  const b = await reservation('T-OVERLAP-B', 'confirmed', '2030-01-11', '2030-01-13');
  await query(
    `insert into public.reservation_rooms(reservation_id,room_id,stay,price_total) values($1,$2,daterange('2030-01-10','2030-01-12','[)'),200000)`,
    [a, room],
  );
  await expect(
    query(
      `insert into public.reservation_rooms(reservation_id,room_id,stay,price_total) values($1,$2,daterange('2030-01-11','2030-01-13','[)'),200000)`,
      [b, room],
    ),
  ).rejects.toThrow();
  const c = await reservation('T-BACK-BACK', 'confirmed', '2030-01-12', '2030-01-14');
  await expect(
    query(
      `insert into public.reservation_rooms(reservation_id,room_id,stay,price_total) values($1,$2,daterange('2030-01-12','2030-01-14','[)'),200000)`,
      [c, room],
    ),
  ).resolves.toBeDefined();
});
it('expires a hold and releases its inventory', async () => {
  const id = await reservation('T-EXPIRED', 'pending_payment', '2030-02-10', '2030-02-12');
  await query(
    `insert into public.reservation_rooms(reservation_id,room_id,stay,price_total) values($1,$2,daterange('2030-02-10','2030-02-12','[)'),200000)`,
    [id, room],
  );
  await query('select public.expire_holds()');
  expect((await query('select status from public.reservations where id=$1', [id])).rows[0].status).toBe(
    'expired',
  );
  expect(
    (await query('select active from public.reservation_rooms where reservation_id=$1', [id])).rows[0].active,
  ).toBe(false);
});
it('enforces discount cap and room allocation availability', async () => {
  const id = await reservation('T-DISCOUNT', 'pending_payment', '2030-03-10', '2030-03-12', 0, 100000);
  await expect(
    query('update public.reservations set discount=1,total=subtotal-1 where id=$1', [id]),
  ).rejects.toThrow('DISCOUNT_EXCEEDS_MAX');
  const free = await reservation('T-ALLOC', 'pending_payment', '2030-04-10', '2030-04-12', 0, 200000);
  await expect(
    query(`select public.hold_room_for_type($1,$2,daterange('2030-04-10','2030-04-12','[)'),200000)`, [
      free,
      roomType,
    ]),
  ).resolves.toBeDefined();
});
it('prices a weekend rate and respects minimum stay', async () => {
  await query(
    "insert into public.rate_calendar(room_type_id,date,price,min_stay,closed) values($1,'2030-05-03',900000,2,false),($1,'2030-05-04',900000,2,false) on conflict(room_type_id,date) do update set price=excluded.price,min_stay=excluded.min_stay",
    [roomType],
  );
  const rows = await query(
    `select sum(coalesce(rc.price,rt.base_price)) total,max(coalesce(rc.min_stay,1)) min from public.room_types rt cross join generate_series('2030-05-03'::date,'2030-05-04'::date,'1 day') d left join public.rate_calendar rc on rc.room_type_id=rt.id and rc.date=d where rt.id=$1 group by rt.id`,
    [roomType],
  );
  expect(Number(rows.rows[0].total)).toBe(1800000);
  expect(Number(rows.rows[0].min)).toBe(2);
});
it('supports the supplied SQL double-booking scenario', async () => {
  const sql = (await fs.readFile('backend/supabase/tests/double_booking.sql', 'utf8')).replace(
    /^\\echo.*$/gm,
    '',
  );
  await expect(db.exec(sql)).resolves.toBeDefined();
});
