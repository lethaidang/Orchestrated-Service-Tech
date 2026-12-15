import Fastify, {type FastifyInstance} from 'fastify';
import cors from '@fastify/cors';
import stat from '@fastify/static';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {initDb, query} from './db.js';
import {registerApiRoutes} from './routes/api.js';
import {registerInboxRoutes} from './routes/inbox.js';
import {registerChannelRoutes} from './routes/channels.js';
import {registerIntegrationRoutes} from './routes/integration.js';
import {registerFnbRoutes} from './routes/fnb.js';
import fs from 'node:fs/promises';
import {findMedia} from './services/media.js';

export async function buildApp(options:{property?:any;initialize?:boolean;logger?:boolean}={}):Promise<FastifyInstance>{
  if(options.initialize!==false)await initDb();
  if(process.env.NODE_ENV==='production'&&!process.env.STAFF_TOKEN)throw new Error('STAFF_TOKEN is required in production');
  const app=Fastify({logger:options.logger??false});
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
  app.get('/chatost.css',async(_req,reply)=>reply.type('text/css; charset=utf-8').send(await readFile(path.join(publicRoot,'chatost.css'))));
  app.get('/chatost.js',async(_req,reply)=>reply.type('text/javascript; charset=utf-8').send(await readFile(path.join(publicRoot,'chatost.js'))));
  app.get('/widget.js',async(_req,reply)=>reply.type('text/javascript; charset=utf-8').send(await readFile(path.join(publicRoot,'widget.js'))));
  app.get('/brand/:name',async(req:any,reply)=>{const name=path.basename(String((req.params as any).name||''));const filename=path.join(publicRoot,'brand',name);try{const body=await fs.readFile(filename);const mime=name.endsWith('.svg')?'image/svg+xml':name.endsWith('.png')?'image/png':'application/octet-stream';return reply.type(mime).send(body);}catch{return reply.code(404).send({error:'Not found'});}});
  app.get('/flags/:name',async(req:any,reply)=>{const name=path.basename(String((req.params as any).name||''));if(!/^([a-z]{2})\.svg$/.test(name))return reply.code(404).send({error:'Not found'});try{const body=await fs.readFile(path.join(publicRoot,'flags',name));return reply.type('image/svg+xml').header('cache-control','public, max-age=86400').send(body);}catch{return reply.code(404).send({error:'Not found'});}});
  app.get('/media/:name',async(req:any,reply)=>{const media=await findMedia(String(req.params.name||''));if(!media)return reply.code(404).send({error:'Not found'});try{const ascii=String(media.original_filename).replace(/[^\x20-\x7E]/g,'_').replace(/["\\]/g,'_');const disposition=/^(image|audio)\//.test(media.mime)||media.mime==='application/pdf'?'inline':'attachment';return reply.header('cache-control','private').header('x-content-type-options','nosniff').header('content-disposition',`${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(media.original_filename)}`).type(media.mime).send(await fs.readFile(media.storage_path));}catch{return reply.code(404).send({error:'Not found'});}});
  const property=options.property||(await query<any>(`select id,name,slug,address,timezone,currency,check_in_time,check_out_time,hold_minutes,max_discount_pct,public_api_key from public.properties where slug='hostia-demo-homestay'`)).rows[0];
  if(!property)throw new Error('Demo property missing');
  if(process.env.NODE_ENV!=='production')await seedInbox(property.id);
  app.get('/',async(_request,reply)=>reply.type('text/html').send(await indexPage(property.public_api_key)));
  app.get('/inbox',async(_request,reply)=>reply.redirect('/'));
  await registerApiRoutes(app,property);
  await registerInboxRoutes(app,property);
  await registerChannelRoutes(app);
  await registerIntegrationRoutes(app,property);
  await registerFnbRoutes(app,property);
  return app;
}

async function seedInbox(propertyId:string){
 const demos=[
  {channel:'messenger',external:'demo-rich-messenger',name:'Mai Anh · Messenger',mode:'ai',unread:1,items:[['guest','Mình đi Đà Lạt cuối tuần, muốn xin lịch trình 3N2Đ ạ.'],['ai','[AI_ITINERARY] Em thiết kế lịch trình riêng cho mình nhé!'],['guest','Có ưu đãi nào nếu mình cọc hôm nay không?'],['ai','[AI_FLASH_DEAL] Em giữ ưu đãi độc quyền cho mình trong 15 phút nhé!'],['guest','Mình gửi voice note: phòng yên tĩnh, có ban công ngắm cảnh. [AI_VOICE_NOTE]']]},
  {channel:'zalo',external:'demo-rich-zalo',name:'Hoàng Minh · Zalo',mode:'ai',unread:1,items:[['guest','Nhờ tư vấn lịch trình săn mây và ăn chơi nhé.'],['ai','[AI_ITINERARY] Đây là lịch trình Đà Lạt 3N2Đ gợi ý cho nhà mình.'],['guest','Giá phòng có thể giảm nếu mình đặt ngay không em?'],['ai','[AI_FLASH_DEAL] Tặng mình ưu đãi riêng giảm 8% trong 15 phút.'],['guest','Voice: nhà mình có 2 người, thích phòng yên tĩnh. [AI_VOICE_NOTE]']]},
  {channel:'instagram',external:'demo-rich-instagram',name:'Thảo Vy · Instagram',mode:'human',unread:1,items:[['guest','Gợi ý giúp mình lịch trình cafe và săn mây nhé!'],['ai','[AI_ITINERARY] Sáng săn mây Cầu Đất, chiều cafe đồi thông, tối chợ đêm.'],['guest','Nếu cọc sớm có ưu đãi không?'],['ai','[AI_FLASH_DEAL] Flash Deal riêng giảm 8%, giữ trong 15 phút.'],['guest','Voice note: mình thích ban công nhìn đồi thông. [AI_VOICE_NOTE]']]},
  {channel:'telegram',external:'demo-rich-telegram',name:'An Nhiên · Telegram',mode:'ai',unread:1,items:[['guest','Could you plan a 3-day Da Lat itinerary for us?'],['ai','[AI_ITINERARY] A personal 3D2N plan: cloud hunting, pine hill cafe, and night market.'],['guest','Any discount if we book now?'],['ai','[AI_FLASH_DEAL] Exclusive 8% offer, held for the next 15 minutes.'],['guest','Voice message: quiet room, balcony, two guests. [AI_VOICE_NOTE]']]},
  {channel:'messenger',external:'demo-messenger-minhanh',name:'Minh Anh',mode:'ai',unread:1,items:[['guest','Chào bạn, cuối tuần này bên mình còn phòng view đồi không ạ?'],['ai','Dạ chào chị Minh Anh! Cuối tuần này bên em còn phòng ạ.'],['guest','Cho mình xem phòng đôi nhé']]},
  {channel:'messenger',external:'demo-messenger-tuan',name:'Tuấn Nguyễn',mode:'ai',unread:0,items:[['guest','Nhà mình có chỗ đậu ô tô không?'],['ai','Dạ có bãi đỗ xe riêng miễn phí ạ.']]},
  {channel:'instagram',external:'demo-instagram-linh',name:'Linh Trần',mode:'human',unread:1,items:[['guest','Hi! Phòng vườn có cho mang thú cưng không?'],['staff','Chào Linh, bên mình có khu vườn rộng và nhận thú cưng nhỏ nhé!']]},
  {channel:'instagram',external:'demo-instagram-ha',name:'Hà Phạm',mode:'ai',unread:0,items:[['guest','Mình muốn đặt phòng cho 2 người cuối tuần này.']]},
  {channel:'zalo',external:'demo-zalo-quynh',name:'Quỳnh Nguyễn',mode:'ai',unread:1,items:[['guest','Mình muốn đặt bungalow 2 đêm, ngày 5/12 ạ'],['ai','Dạ em đã kiểm tra lịch, bungalow còn phòng ạ.']]},
  {channel:'zalo',external:'demo-zalo-nam',name:'Nam Lê',mode:'ai',unread:0,items:[['guest','Cho mình hỏi giờ nhận phòng là mấy giờ?']]},
  {channel:'web',external:'demo-web-guest',name:'Khách mới · Web',mode:'ai',unread:0,items:[['guest','Bên mình có chỗ đậu ô tô không?'],['ai','Dạ Homestay có bãi đỗ xe riêng miễn phí ngay trong khuôn viên ạ.']]},
  {channel:'web',external:'demo-web-thao',name:'Thảo Vũ',mode:'ai',unread:0,items:[['guest','Có phòng gia đình cho 4 người không?']]}
 ];
 for(const d of demos){
  const ins=await query<any>(`insert into public.conversations(property_id,channel,external_user_id,guest_display_name,mode,unread_count,last_message_at) values($1,$2,$3,$4,$5,$6,now()) on conflict(property_id,channel,external_user_id) do update set guest_display_name=excluded.guest_display_name returning id`,[propertyId,d.channel,d.external,d.name,d.mode,d.unread]);
  const id=ins.rows[0].id;const count=await query<any>('select count(*)::int as n from public.messages where conversation_id=$1',[id]);if(count.rows[0].n)continue;
  for(let i=0;i<d.items.length;i++){const [role,content]=d.items[i];const ago=(d.items.length-i)*3;await query('insert into public.messages(conversation_id,role,content,direction,delivery_status,sender_name,created_at) values($1,$2,$3,$4,\'sent\',$5,now()-($6||\' minutes\')::interval)',[id,role,content,role==='guest'?'in':'out',role==='guest'?d.name:null,ago]);}
  const last=d.items[d.items.length-1][1];await query('update public.conversations set last_message_preview=$2 where id=$1',[id,last]);
 }
 const linked=(await query<any>(`select id from public.conversations where property_id=$1 and external_user_id='demo-messenger-minhanh'`,[propertyId])).rows[0];
 const reservation=await query<any>(`select id from public.reservations where property_id=$1 and code='INBOX-DEMO-RES'`,[propertyId]);
 if(linked&&!reservation.rows[0])await query(`insert into public.reservations(property_id,conversation_id,code,status,check_in,check_out,adults,children,subtotal,discount,total,hold_expires_at,source) values($1,$2,'INBOX-DEMO-RES','confirmed',current_date+7,current_date+9,2,0,1700000,0,1700000,null,'ai_chat')`,[propertyId,linked.id]);
}

// The website lives in ./index.html. The server fills in the booking widget key and, outside production,
// the demo staff token for ChatOST. Read per request so edits to index.html show up on refresh.
async function indexPage(key:string){
  const html=await readFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../index.html'),'utf8');
  return html.replaceAll('__HOSTIA_WIDGET_KEY__',escapeAttr(String(key))).replaceAll('__CHATOST_ATTRS__',chatostAttrs());
}
function escapeAttr(value:string){return value.replace(/[&"<>]/g,c=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[c]!));}

// ChatOST staff inbox: in dev the page carries the demo staff token so the owner can try it at once.
// In production no token is embedded; the panel asks staff to sign in instead.
function chatostAttrs(){
  if(process.env.NODE_ENV==='production')return '';
  return ` data-dev="1" data-staff-token="${escapeAttr(String(process.env.STAFF_TOKEN||'demo-staff'))}"`;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  try{process.loadEnvFile();}catch{/* chưa có file .env → chạy không có khoá AI */}
  await initDb();
  const app=await buildApp({initialize:false,logger:true});
  setInterval(()=>void query('select public.expire_holds()').catch(error=>app.log.error(error)),30_000).unref();
  const port=Number(process.env.PORT||3000);
  await app.listen({port,host:'0.0.0.0'});
  app.log.info(`HostIA ${process.env.DATABASE_URL?'Postgres':'PGlite'} listening on ${port}`);
  // bring every existing conversation up to the current rules (runs once, in the background)
  void import('./services/maintenance.js').then(m=>m.runBackfillOnce(msg=>app.log.info(msg))).catch(error=>app.log.error(error));
}


