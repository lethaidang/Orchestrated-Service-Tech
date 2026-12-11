import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { query } from '../db.js';

export const MEDIA_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export async function storeMedia(
  propertyId: string,
  conversationId: string | null,
  data: Buffer,
  mime: string,
  filename: string
) {
  if (!MEDIA_TYPES.has(mime)) {
    throw Object.assign(new Error('Unsupported attachment type'), { statusCode: 415 });
  }
  if (!data.length || data.length > 20 * 1024 * 1024) {
    throw Object.assign(new Error('Attachment must be up to 20 MB'), { statusCode: 413 });
  }
  const id = randomUUID();
  const dir = path.join(process.cwd(), '.data', 'media');
  await fs.mkdir(dir, { recursive: true });
  const storagePath = path.join(dir, id);
  await fs.writeFile(storagePath, data);

  const safeName = String(filename || 'attachment').slice(0, 250);
  await query(
    'insert into public.media_files(id, property_id, conversation_id, original_filename, mime, byte_size, storage_path) values($1,$2,$3,$4,$5,$6,$7)',
    [id, propertyId, conversationId, safeName, mime, data.length, storagePath]
  );

  return {
    id,
    url: `/media/${id}`,
    name: safeName,
    mime,
    size: data.length,
  };
}

export async function findMedia(id: string) {
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const r = await query<any>('select * from public.media_files where id=$1', [id]);
  return r.rows[0] || null;
}
