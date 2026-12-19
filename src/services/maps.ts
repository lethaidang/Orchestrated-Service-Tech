// Bản đồ giao hàng (OpenStreetMap, miễn phí, không cần khoá): gợi ý địa chỉ khách (Photon), quãng đường quán → khách (OSRM),
// tiền ship tính theo kiểu Grab. Dùng ở phần "Lên món" (khi chọn Giao tận nơi) và khung "Đặt shipper giao hàng".
import {FnbError} from './fnb.js';
import {fold} from './extract.js';

// Toạ độ quán (Hẻm 212B Nguyễn Trãi, Cầu Ông Lãnh, Q1 — tra từ OpenStreetMap): điểm xuất phát khi tính đường.
const SHOP_COORD={lat:10.7651858,lon:106.6871501};
const UA={'User-Agent':'ChatOS-inbox/1.0 (restaurant staff inbox)'};

// Tiền ship tham khảo GrabExpress Siêu Tốc (xe máy, TP.HCM): 16.000đ cho 2 km đầu, mỗi km tiếp theo 5.000đ,
// làm tròn lên bội 1.000đ. Nguồn: các trang tổng hợp giá Grab (không có bảng giá chính thức 2026) —
// kiểm tra lại trên app Grab rồi sửa 3 số dưới đây nếu khác.
export const SHIP_PRICE={baseKm:2,baseFee:16000,perKm:5000};
export function grabShipFee(km:number){
 const extra=Math.max(0,km-SHIP_PRICE.baseKm)*SHIP_PRICE.perKm;
 return Math.ceil((SHIP_PRICE.baseFee+extra)/1000)*1000;
}

async function osmJson(url:string){
 const r=await fetch(url,{headers:UA,signal:AbortSignal.timeout(10_000)}).catch(()=>null);
 if(!r||!r.ok)throw new FnbError('Bản đồ đang bận, thử lại sau ít giây.',502);
 return r.json() as any;
}

// Gợi ý địa chỉ khi nhân viên gõ (chỉ Việt Nam, ưu tiên quanh quán)
export async function suggestPlaces(input:string){
 const q=String(input||'').trim().slice(0,200);if(q.length<3)return [];
 const j=await osmJson('https://photon.komoot.io/api/?'+new URLSearchParams({q,limit:'10',lat:String(SHOP_COORD.lat),lon:String(SHOP_COORD.lon)}));
 return (j.features||[]).filter((f:any)=>f.properties?.countrycode==='VN').slice(0,6).map((f:any)=>{
  const p=f.properties,[lon,lat]=f.geometry.coordinates;
  const main=[p.housenumber,p.street].filter(Boolean).join(' ')||p.name||'';
  const secondary=[p.housenumber||p.street?p.name:null,p.locality,p.district,p.city].filter((x:any)=>x&&x!==main).join(', ');
  return {place_id:`osm:${lat},${lon}`,main,secondary,address:[main,secondary,'Việt Nam'].filter(Boolean).join(', ')};
 });
}

// Quãng đường (theo đường đi) từ quán tới điểm đã chọn + tiền ship
export async function deliveryQuote(placeId:string,address:string){
 const m=/^osm:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(String(placeId||''));if(!m)throw new FnbError('Địa điểm không hợp lệ.');
 const j=await osmJson(`https://router.project-osrm.org/route/v1/driving/${SHOP_COORD.lon},${SHOP_COORD.lat};${m[2]},${m[1]}?overview=false`);
 const r=j.routes?.[0];if(!r?.distance)throw new FnbError('Không tìm được đường đi tới địa chỉ này.',422);
 const km=Math.round(r.distance/100)/10;
 return {address:String(address||'').trim().slice(0,300),km,minutes:Math.max(1,Math.round(r.duration/60)),fee:grabShipFee(km)};
}

// Cách tính phí ship bằng lời (cho AI và gợi ý trả lời nhân viên)
export const shipRuleText=()=>`phí ship tính theo km đường đi từ quán: ${SHIP_PRICE.baseFee.toLocaleString('vi-VN')}đ cho ${SHIP_PRICE.baseKm} km đầu, mỗi km tiếp theo ${SHIP_PRICE.perKm.toLocaleString('vi-VN')}đ`;

// AI: địa chỉ khách viết bằng chữ → địa điểm khớp nhất trên bản đồ → km + phí ship (null nếu không tìm được)
export async function quoteAddress(text:string){
 // chỉ nhận gợi ý có tên đường / tên địa điểm khớp chữ khách viết (vd. "02 Hải Triều" ≠ "2 Hàm Nghi"); không khớp → null, không đoán
 const said=fold(text),words=(s:string)=>fold(s).match(/[a-z]+/g)||[];
 const pick=async(q:string)=>(await suggestPlaces(q)).find((s:any)=>{const w=words(s.main);return w.length>0&&w.every(x=>said.includes(x));});
 // bản đồ không biết tên phường/quận cũ ("Bến Nghé, Quận 1") → thử lại với phần "số nhà + tên đường" trước dấu phẩy đầu
 const street=text.split(',')[0]!.trim();
 const best=await pick(text)||(street!==text.trim()&&/\d+[a-z]?(?:\/\d+)*\s+\p{L}/u.test(street)?await pick(street):undefined);if(!best)return null;
 const q=await deliveryQuote(best.place_id,best.address);
 return {...q,matched:best.address};
}
