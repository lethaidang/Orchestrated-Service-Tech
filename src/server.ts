import Fastify, {type FastifyInstance} from 'fastify';
import cors from '@fastify/cors';
import stat from '@fastify/static';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {initDb, query, closeDb} from './db.js';
import {registerAuthRoutes} from './routes/auth.js';
import {registerApiRoutes} from './routes/api.js';
import {registerInboxRoutes} from './routes/inbox.js';
import {registerChannelRoutes} from './routes/channels.js';
import {registerIntegrationRoutes} from './routes/integration.js';
import {registerFnbRoutes} from './routes/fnb.js';
import fs from 'node:fs/promises';
import {findMedia} from './services/media.js';
import {safeEqual} from './utils/security.js';
import {readFileRow} from './services/file-store.js';

export async function buildApp(options:{property?:any;initialize?:boolean;logger?:boolean}={}):Promise<FastifyInstance>{
  if(options.initialize!==false)await initDb();
  if(process.env.NODE_ENV==='production'&&(!process.env.STAFF_TOKEN||process.env.STAFF_TOKEN==='demo-staff'))throw new Error('STAFF_TOKEN is required in production (đặt mã riêng, không dùng demo-staff)');
  // Trên hosting, web đứng sau 1 lớp proxy → lấy IP thật của khách từ lớp đó (dùng cho giới hạn gửi tin)
  const app=Fastify({logger:options.logger??false,trustProxy:process.env.NODE_ENV==='production'?(_ip:string,hop:number)=>hop===0:false});
  // Mã/ID sai định dạng (vd. "abc" thay vì UUID) → Postgres báo 22P02 → trả 400 thay vì lỗi máy chủ 500.
  app.setErrorHandler((error:any,_req,reply)=>{if(error?.code==='22P02')return reply.code(400).send({error:'Mã không hợp lệ.'});throw error;});
  app.addContentTypeParser(['image/jpeg','image/png','image/webp','image/gif','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','audio/webm','audio/ogg','audio/mp4','audio/mpeg'],{parseAs:'buffer',bodyLimit:20*1024*1024},(_req,body,done)=>done(null,body));
  app.addContentTypeParser('application/x-www-form-urlencoded',{parseAs:'string'},(_req,body,done)=>done(null,body));
  app.removeContentTypeParser('application/json');
  app.decorateRequest('rawBody',null);
  app.addContentTypeParser('application/json',{parseAs:'string'},(req,body,done)=>{
    (req as any).rawBody=body;
    try{done(null,JSON.parse(body as string));}catch(error){done(error as Error,undefined);}
  });
  await app.register(cors,{origin:(origin,cb)=>{if(process.env.NODE_ENV!=='production')return cb(null,true);const allowed=(process.env.ALLOWED_ORIGIN||'').split(',').map(v=>v.trim()).filter(Boolean);cb(null,!allowed.length||allowed.includes(String(origin||'')));}});
  const sourceRoot=path.dirname(fileURLToPath(import.meta.url));
  const publicRoot=path.resolve(sourceRoot,'../public');
  await app.register(stat,{root:publicRoot,prefix:'/public/',decorateReply:false});
  app.get('/chatos.css',async(_req,reply)=>reply.header('cache-control','no-cache').type('text/css; charset=utf-8').send(await readFile(path.join(publicRoot,'chatos.css'))));
  app.get('/chatos.js',async(_req,reply)=>reply.header('cache-control','no-cache').type('text/javascript; charset=utf-8').send(await readFile(path.join(publicRoot,'chatos.js'))));
  app.get('/widget.js',async(_req,reply)=>reply.header('cache-control','no-cache').type('text/javascript; charset=utf-8').send(await readFile(path.join(publicRoot,'widget.js'))));
  app.get('/brand/:name',async(req:any,reply)=>{const name=path.basename(String((req.params as any).name||''));const filename=path.join(publicRoot,'brand',name);try{const body=await fs.readFile(filename);const mime=name.endsWith('.svg')?'image/svg+xml':name.endsWith('.png')?'image/png':'application/octet-stream';return reply.type(mime).send(body);}catch{return reply.code(404).send({error:'Not found'});}});
  app.get('/flags/:name',async(req:any,reply)=>{const name=path.basename(String((req.params as any).name||''));if(!/^([a-z]{2})\.svg$/.test(name))return reply.code(404).send({error:'Not found'});try{const body=await fs.readFile(path.join(publicRoot,'flags',name));return reply.type('image/svg+xml').header('cache-control','public, max-age=86400').send(body);}catch{return reply.code(404).send({error:'Not found'});}});
  app.get('/media/:name',async(req:any,reply)=>{const media=await findMedia(String(req.params.name||''));if(!media)return reply.code(404).send({error:'Not found'});try{const ascii=String(media.original_filename).replace(/[^\x20-\x7E]/g,'_').replace(/["\\]/g,'_');const disposition=/^(image|audio)\//.test(media.mime)||media.mime==='application/pdf'?'inline':'attachment';return reply.header('cache-control','private').header('x-content-type-options','nosniff').header('content-disposition',`${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(media.original_filename)}`).type(media.mime).send(await readFileRow(media));}catch{return reply.code(404).send({error:'Not found'});}});
  const property=options.property||(await query<any>(`select id,name,slug,address,timezone,currency,check_in_time,check_out_time,hold_minutes,max_discount_pct,public_api_key from public.properties where slug='hostia-demo-homestay'`)).rows[0];
  if(!property)throw new Error('Demo property missing');
  if(process.env.NODE_ENV!=='production'){
    await seedInbox(property.id);
    // Bản chạy thử: mỗi lần tải lại trang (F5) ChatOS gọi API này để làm lại demo từ đầu.
    app.post('/api/v1/inbox/dev/reset',async(req:any,reply)=>{if(!safeEqual(req.headers['x-staff-token'],process.env.STAFF_TOKEN||'demo-staff'))return reply.code(401).send({error:'Unauthorized'});await resetInbox(property.id);return {ok:true};});
  }
  app.get('/version',async()=>{const {aiHealth,aiProvider}=await import('./services/agent.js');return {commit:(process.env.RENDER_GIT_COMMIT||'local').slice(0,7),ai:aiProvider(),...aiHealth};}); // web thật đang chạy bản nào (Render tự gán RENDER_GIT_COMMIT)
  app.get('/',async(_request,reply)=>reply.header('cache-control','no-cache').type('text/html').send(await indexPage(property.public_api_key)));
  app.get('/inbox',async(_request,reply)=>reply.redirect('/'));
  await registerAuthRoutes(app); // trước các route khác: phiên đăng nhập email được nhận ở mọi API hộp thư
  await registerApiRoutes(app,property);
  await registerInboxRoutes(app,property);
  await registerChannelRoutes(app);
  await registerIntegrationRoutes(app,property);
  await registerFnbRoutes(app,property);
  return app;
}

// Chat mẫu để test ChatOS (quán ăn): đặt món giao tận nơi / mang về, đặt bàn, hỏi giờ mở cửa, khách nước ngoài.
// Chỉ tạo khi hộp thư còn trống — không chèn thêm vào hộp thư đang dùng, không tạo lại chat đã xoá.
async function seedInbox(propertyId:string){
 const has=await query<any>('select 1 from public.conversations where property_id=$1 limit 1',[propertyId]);if(has.rows[0])return;
 const demos=[
  {channel:'messenger',external:'demo-fnb-delivery',name:'Hoàng Yến',mode:'ai',unread:1,items:[['guest','Cho mình 2 phở bò tái với 1 trà đào cam sả'],['ai','Dạ em ghi nhận 2 Phở bò tái, 1 Trà đào cam sả ạ. Anh/chị muốn mang về hay giao tận nơi ạ?'],['guest','giao tận nơi nha, 25 Lê Thánh Tôn, Bến Nghé, Q1']]},
  {channel:'zalo',external:'demo-fnb-takeaway',name:'Đức Anh',mode:'ai',unread:1,items:[['guest','Cho em 3 cơm gà xối mỡ'],['ai','Dạ em ghi nhận 3 Cơm gà xối mỡ ạ. Anh/chị muốn mang về hay giao tận nơi ạ?'],['guest','mang về ạ, Trần Đức Anh 0903 456 789']]},
  {channel:'instagram',external:'demo-fnb-table',name:'Bảo Ngọc',mode:'ai',unread:1,items:[['guest','Tối mai quán còn bàn cho 4 người lúc 19h không ạ?']]},
  {channel:'messenger',external:'demo-fnb-hours',name:'Thu Trang',mode:'ai',unread:0,items:[['guest','Quán mở cửa mấy giờ vậy?']]},
  {channel:'web',external:'demo-fnb-foreign',name:'Sarah Johnson',mode:'ai',unread:1,items:[['guest','Hi, can I order 2 spaghetti bolognese for delivery?']]}
 ];
 for(const d of demos){
  const ins=await query<any>(`insert into public.conversations(property_id,channel,external_user_id,guest_display_name,mode,unread_count,last_message_at) values($1,$2,$3,$4,$5,$6,now()) on conflict(property_id,channel,external_user_id) do update set guest_display_name=excluded.guest_display_name returning id`,[propertyId,d.channel,d.external,d.name,d.mode,d.unread]);
  const id=ins.rows[0].id;const count=await query<any>('select count(*)::int as n from public.messages where conversation_id=$1',[id]);if(count.rows[0].n)continue;
  for(let i=0;i<d.items.length;i++){const [role,content]=d.items[i];const ago=(d.items.length-i)*3;await query('insert into public.messages(conversation_id,role,content,direction,delivery_status,sender_name,created_at) values($1,$2,$3,$4,\'sent\',$5,now()-($6||\' minutes\')::interval)',[id,role,content,role==='guest'?'in':'out',role==='guest'?d.name:null,ago]);}
  const last=d.items[d.items.length-1][1];await query('update public.conversations set last_message_preview=$2 where id=$1',[id,last]);
 }
}

// Xoá hết chat (kèm tin nhắn, thông tin khách, tóm tắt… — xoá dây chuyền) và đơn / đặt bàn lên từ chat, rồi tạo lại chat mẫu.
async function resetInbox(propertyId:string){
 for(const t of ['orders','table_bookings'])await query(`delete from public.${t} where property_id=$1 and conversation_id is not null`,[propertyId]);
 await query('delete from public.conversations where property_id=$1',[propertyId]);
 await seedInbox(propertyId);
}

// The website lives in ./index.html. The server fills in the booking widget key and, outside production,
// the demo staff token for ChatOS. Read per request so edits to index.html show up on refresh.
async function indexPage(key:string){
  const html=await readFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../index.html'),'utf8');
  return html.replaceAll('__HOSTIA_WIDGET_KEY__',escapeAttr(String(key))).replaceAll('__CHATOS_ATTRS__',chatosAttrs());
}
function escapeAttr(value:string){return value.replace(/[&"<>]/g,c=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[c]!));}

// ChatOS staff inbox: in dev the page carries the demo staff token so the owner can try it at once.
// In production no token is embedded; the panel asks staff to sign in instead.
function chatosAttrs(){
  if(process.env.NODE_ENV==='production')return '';
  return ` data-dev="1" data-staff-token="${escapeAttr(String(process.env.STAFF_TOKEN||'demo-staff'))}"`;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  if(process.argv.includes('--production'))process.env.NODE_ENV='production'; // npm start: luôn là bản chính thức
  try{process.loadEnvFile();}catch{/* chưa có file .env → chạy không có khoá AI */}
  if(!process.env.PUBLIC_BASE_URL&&process.env.RENDER_EXTERNAL_URL)process.env.PUBLIC_BASE_URL=process.env.RENDER_EXTERNAL_URL; // Render tự cho biết địa chỉ web
  await initDb();
  const app=await buildApp({initialize:false,logger:true});
  setInterval(()=>void query('select public.expire_holds()').catch(error=>app.log.error(error)),30_000).unref();
  const port=Number(process.env.PORT||3000);
  await app.listen({port,host:'0.0.0.0'});
  // Ctrl+C / tắt máy: đóng server rồi đóng DB cho xong việc ghi (tắt ngang lúc đang ghi là cách DB PGlite bị hỏng)
  let closing=false;const shutdown=async(sig:string)=>{if(closing)return;closing=true;app.log.info(`${sig}: đóng server và DB…`);try{await app.close();await closeDb();}finally{process.exit(0);}};
  for(const sig of ['SIGINT','SIGTERM','SIGBREAK'] as const)process.on(sig,()=>void shutdown(sig));
  app.log.info(`OSTAI ${process.env.DATABASE_URL?'Postgres':'PGlite'} listening on ${port}`);
  // Render bản miễn phí cho web ngủ sau 15 phút không ai vào → web tự gọi địa chỉ công khai của mình 10 phút một lần.
  // Tắt bằng biến KEEP_AWAKE=0 (vd. khi đã lên gói trả tiền).
  const self=process.env.RENDER_EXTERNAL_URL;
  if(self&&process.env.KEEP_AWAKE!=='0')setInterval(()=>void fetch(self,{method:'HEAD',signal:AbortSignal.timeout(30_000)}).catch(()=>{}),10*60_000).unref();
  // bring every existing conversation up to the current rules (runs once, in the background)
  void import('./services/maintenance.js').then(m=>m.runBackfillOnce(msg=>app.log.info(msg))).catch(error=>app.log.error(error));
}


