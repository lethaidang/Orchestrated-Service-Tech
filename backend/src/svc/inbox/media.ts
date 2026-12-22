// Inbox-service: tệp đính kèm trong chat (ảnh, PDF, Word, Excel, tin thoại): lưu và tìm theo tên.
import { randomBytes } from 'node:crypto';
import { query } from '../../db.js';
import { removeStored, saveFile } from '../../shared/file-store.js';

export const MEDIA_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  // tin nhắn thoại ghi âm từ trình duyệt (Chrome/Edge: webm, Firefox: ogg, Safari: mp4)
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
]);
export async function storeMedia(
  propertyId: string,
  conversationId: string,
  data: Buffer,
  mime: string,
  filename: string,
) {
  const token = randomBytes(32).toString('base64url'),
    { storage, bytes } = await saveFile('media', token, data);
  try {
    await query(
      'insert into svc_inbox.media_files(token,property_id,conversation_id,storage_path,mime,original_filename,byte_size,data) values($1,$2,$3,$4,$5,$6,$7,$8)',
      [token, propertyId, conversationId, storage, mime, filename, data.length, bytes],
    );
  } catch (error) {
    await removeStored(storage);
    throw error;
  }
  return { token, path: storage, url: `/media/${token}`, name: filename, mime, size: data.length };
}
export async function findMedia(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return (await query<any>('select * from svc_inbox.media_files where token=$1', [token])).rows[0] || null;
}
