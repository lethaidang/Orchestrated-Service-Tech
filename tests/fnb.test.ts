import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {closeDb,initDb,query} from '../src/db.js';
import {getMenu,checkTables,bookTable,createOrder,updateOrder,markOrder,latestForConversation,FnbError} from '../src/services/fnb.js';

const P='10000000-0000-4000-8000-000000000001';
// ngày mai theo giờ Việt Nam (luôn ở tương lai, trong giờ mở cửa 07:00–22:00)
const tomorrow=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(Date.now()+86400000));
let conv='';
beforeAll(async()=>{await initDb({memory:true});conv=(await query<any>("insert into public.conversations(property_id,channel,external_user_id) values($1,'web',$2) returning id",[P,'fnb-'+crypto.randomUUID()])).rows[0].id;});
afterAll(async()=>{await closeDb();});

describe('F&B: thực đơn, đặt bàn, đơn món, shipper',()=>{
 it('thực đơn demo có món và giá',async()=>{const m=await getMenu(P);expect(m.length).toBeGreaterThanOrEqual(8);expect(m.find(x=>x.name==='Phở bò tái')?.price).toBe(65000);});

 it('đặt bàn: chọn bàn nhỏ nhất đủ chỗ, không cho trùng giờ khi hết bàn, chặn ngoài giờ mở cửa',async()=>{
  const d=tomorrow();
  const free=await checkTables(P,d,'19:00',4);expect(free.available).toBe(true);
  const b=await bookTable(P,{conversation_id:conv,guest_name:'Lan',guest_phone:'0912345678',party_size:8,date:d,time:'19:00'});
  expect(b.table_code).toBe('P01');expect(b.code).toMatch(/^BAN-/);
  await expect(bookTable(P,{guest_name:'Minh',guest_phone:'0900000000',party_size:9,date:d,time:'20:00'})).rejects.toBeInstanceOf(FnbError); // phòng riêng đã kín
  await expect(checkTables(P,d,'23:30',2)).rejects.toThrow(/giờ mở cửa/);
 });

 it('đơn giao hàng: giá lấy từ thực đơn, cộng phí ship, bắt buộc địa chỉ; shipper trước khi "đang giao"',async()=>{
  await expect(createOrder(P,{fulfillment:'delivery',guest_name:'An',guest_phone:'0911',items:[{name:'Phở bò tái',qty:1}]})).rejects.toThrow(/địa chỉ/);
  await expect(createOrder(P,{guest_name:'An',guest_phone:'0911',items:[{name:'Pizza hải sản',qty:1}]})).rejects.toThrow(/thực đơn/);
  const o=await createOrder(P,{conversation_id:conv,fulfillment:'delivery',guest_name:'An',guest_phone:'0911222333',address:'5 Hai Bà Trưng, Đà Lạt',items:[{name:'pho bo tai',qty:2,price:1},{name:'Cà phê sữa đá',qty:1}]});
  expect(o.subtotal).toBe(65000*2+35000);expect(o.delivery_fee).toBe(15000);expect(o.total).toBe(o.subtotal+15000);
  await expect(updateOrder(P,o.id,{status:'delivering'})).rejects.toThrow(/shipper/);
  const u=await updateOrder(P,o.id,{shipper_name:'Tuấn',shipper_phone:'0988',status:'delivering'});
  expect(u).toMatchObject({status:'delivering',shipper_name:'Tuấn'});
  const fee=await updateOrder(P,o.id,{delivery_fee:25000});expect(fee.delivery_fee).toBe(25000);expect(fee.total).toBe(o.subtotal+25000);
  await expect(updateOrder(P,o.id,{delivery_fee:-1})).rejects.toThrow(/Tiền ship/);
  expect((await markOrder(P,o.id,'paid')).payment_status).toBe('paid');
  await expect(updateOrder(P,o.id,{delivery_fee:30000})).rejects.toThrow(/đã thanh toán/);
  const last=await latestForConversation(conv);expect(last.order?.code).toBe(o.code);expect(last.booking?.table_code).toBe('P01');
 });

 it('đổi sang mang về thì bỏ phí ship',async()=>{
  const o=await createOrder(P,{fulfillment:'delivery',guest_name:'B',guest_phone:'0922',address:'x',items:[{name:'Bánh flan caramel',qty:1}]});
  const t=await updateOrder(P,o.id,{fulfillment:'takeaway'});expect(t.delivery_fee).toBe(0);expect(t.total).toBe(25000);
 });
});
