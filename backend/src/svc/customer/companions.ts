// Customer-service (bản khách sạn cũ): người đi cùng, ảnh giấy tờ của họ (tự xoá đúng hạn).
import { randomUUID, createHash } from 'node:crypto';
import { query } from '../../db.js';
import { removeStored, saveFile } from '../../shared/file-store.js';
import { broadcast } from '../../shared/events.js';

// Accompanying guests (#2..#N). Guest #1 is the booker kept in guest_profiles.
export type Companion = {
  idx: number;
  id_type: 'cccd' | 'passport';
  id_front: { file_id: string } | null;
  id_back: { file_id: string } | null;
};

export async function listCompanions(conversationId: string, adults: number): Promise<Companion[]> {
  const n = Math.max(1, Math.min(20, Number(adults) || 1));
  const rows = (
    await query<any>(
      'select * from svc_customer.guest_companions where conversation_id=$1 and idx<=$2 order by idx',
      [conversationId, n],
    )
  ).rows;
  const byIdx = new Map(rows.map((r: any) => [Number(r.idx), r]));
  const out: Companion[] = [];
  for (let i = 2; i <= n; i++) {
    const r: any = byIdx.get(i);
    out.push({
      idx: i,
      id_type: r?.id_type === 'passport' ? 'passport' : 'cccd',
      id_front: r?.id_front_file_id ? { file_id: r.id_front_file_id } : null,
      id_back: r?.id_back_file_id ? { file_id: r.id_back_file_id } : null,
    });
  }
  return out;
}

export function missingCompanions(list: Companion[]) {
  const m: string[] = [];
  for (const c of list) {
    if (!c.id_front)
      m.push(c.id_type === 'passport' ? `ảnh hộ chiếu khách ${c.idx}` : `ảnh mặt trước CCCD khách ${c.idx}`);
    if (c.id_type === 'cccd' && !c.id_back) m.push(`ảnh mặt sau CCCD khách ${c.idx}`);
  }
  return m;
}

async function ensureRow(conversationId: string, propertyId: string, idx: number) {
  await query(
    'insert into svc_customer.guest_companions(conversation_id,idx,property_id) values($1,$2,$3) on conflict do nothing',
    [conversationId, idx, propertyId],
  );
}

export async function setCompanionType(
  conversationId: string,
  propertyId: string,
  idx: number,
  idType: string,
) {
  if (!['cccd', 'passport'].includes(idType))
    throw Object.assign(new Error('invalid id_type'), { statusCode: 400 });
  await ensureRow(conversationId, propertyId, idx);
  await query(
    'update svc_customer.guest_companions set id_type=$1,updated_at=now() where conversation_id=$2 and idx=$3',
    [idType, conversationId, idx],
  );
  broadcast('companions.updated', { conversation_id: conversationId });
}

export async function storeCompanionImage({
  propertyId,
  conversationId,
  idx,
  side,
  mime,
  data,
}: {
  propertyId: string;
  conversationId: string;
  idx: number;
  side: 'front' | 'back';
  mime: string;
  data: Buffer;
}) {
  const type = String(mime || '').split(';')[0];
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(type))
    throw Object.assign(new Error('Unsupported image type'), { statusCode: 415 });
  if (!data.length || data.length > 8 * 1024 * 1024)
    throw Object.assign(new Error('Image must be up to 8 MB'), { statusCode: 413 });
  await ensureRow(conversationId, propertyId, idx);
  const old = (
    await query<any>('select * from svc_customer.guest_companions where conversation_id=$1 and idx=$2', [
      conversationId,
      idx,
    ])
  ).rows[0];
  const id = randomUUID(),
    { storage, bytes } = await saveFile('private/' + propertyId, id, data);
  await query(
    'insert into svc_customer.private_files(id,property_id,conversation_id,kind,mime,bytes,storage_path,sha256,data) values($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [
      id,
      propertyId,
      conversationId,
      side === 'front' ? 'companion_front' : 'companion_back',
      type,
      data.length,
      storage,
      createHash('sha256').update(data).digest('hex'),
      bytes,
    ],
  );
  const col = side === 'front' ? 'id_front_file_id' : 'id_back_file_id';
  await query(
    `update svc_customer.guest_companions set ${col}=$1,updated_at=now() where conversation_id=$2 and idx=$3`,
    [id, conversationId, idx],
  );
  if (old?.[col]) await removeFile(old[col], propertyId);
  broadcast('companions.updated', { conversation_id: conversationId });
  return id;
}

export async function deleteCompanionImage(
  conversationId: string,
  propertyId: string,
  idx: number,
  side: 'front' | 'back',
) {
  const col = side === 'front' ? 'id_front_file_id' : 'id_back_file_id';
  const row = (
    await query<any>('select * from svc_customer.guest_companions where conversation_id=$1 and idx=$2', [
      conversationId,
      idx,
    ])
  ).rows[0];
  if (!row?.[col]) return;
  await query(
    `update svc_customer.guest_companions set ${col}=null,updated_at=now() where conversation_id=$1 and idx=$2`,
    [conversationId, idx],
  );
  await removeFile(row[col], propertyId);
  broadcast('companions.updated', { conversation_id: conversationId });
}

async function removeFile(fileId: string, propertyId: string) {
  const f = (
    await query<any>(
      'delete from svc_customer.private_files where id=$1 and property_id=$2 returning storage_path',
      [fileId, propertyId],
    )
  ).rows[0];
  if (f) await removeStored(f.storage_path);
}
