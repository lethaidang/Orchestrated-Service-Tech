import {randomBytes} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {query} from '../db.js';

export const MEDIA_TYPES=new Set(['image/jpeg','image/png','image/webp','image/gif','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
 // tin nhắn thoại ghi âm từ trình duyệt (Chrome/Edge: webm, Firefox: ogg, Safari: mp4)
 'audio/webm','audio/ogg','audio/mp4','audio/mpeg']);
const root=path.join(process.cwd(),'.data','media');
export async function storeMedia(propertyId:string,conversationId:string,data:Buffer,mime:string,filename:string){
 const token=randomBytes(32).toString('base64url'),storage=path.join(root,token);await fs.mkdir(root,{recursive:true});await fs.writeFile(storage,data,{flag:'wx'});
 try{await query('insert into public.media_files(token,property_id,conversation_id,storage_path,mime,original_filename,byte_size) values($1,$2,$3,$4,$5,$6,$7)',[token,propertyId,conversationId,storage,mime,filename,data.length]);}catch(error){await fs.rm(storage,{force:true});throw error;}
 return {token,path:storage,url:`/media/${token}`,name:filename,mime,size:data.length};
}
export async function findMedia(token:string){if(!/^[A-Za-z0-9_-]{43}$/.test(token))return null;return (await query<any>('select * from public.media_files where token=$1',[token])).rows[0]||null;}
