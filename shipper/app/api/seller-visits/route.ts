import { env } from 'cloudflare:workers';
import { validateVisit } from '@/lib/seller-visits.mjs';
const headers={'Cache-Control':'no-store'};
function db(){if(!env.DB)throw new Error('Database unavailable');return env.DB;}
function json(data:unknown,status=200){return Response.json(data,{status,headers});}
function originOK(request:Request){const origin=request.headers.get('origin');return !origin||origin===new URL(request.url).origin;}
const insert=`INSERT INTO seller_visits (id,seller_id,timestamp,day_of_week,hour,package_count,waiting_minutes,delivery_area,distance_km,earning,duration_minutes,grouped_order_count,quality,latitude,longitude) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`;
export async function POST(request:Request){
 if(!originOK(request))return json({error:'Yêu cầu không hợp lệ.'},403);
 let v;try{const raw=await request.text();if(raw.length>10000)throw new Error('Dữ liệu quá lớn.');v=validateVisit(JSON.parse(raw).visit);}catch(e){return json({error:(e as Error).message},400);}
 try{
  const seller=await db().prepare('SELECT id FROM points WHERE id=?').bind(v.sellerId).first();if(!seller)return json({error:'Seller này không còn trong danh bạ.'},404);
  const result=await db().prepare(insert).bind(v.id,v.sellerId,v.timestamp,v.dayOfWeek,v.hour,v.packageCount,v.waitingMinutes,v.deliveryArea,v.distanceKm,v.earning,v.durationMinutes,v.groupedOrderCount,v.quality,v.latitude,v.longitude).run();
  if(!result.meta.changes){const previous=await db().prepare('SELECT seller_id FROM seller_visits WHERE id=?').bind(v.id).first<{seller_id:string}>();if(previous?.seller_id!==v.sellerId)return json({error:'Mã ghi nhận đã được sử dụng.'},409);return json({id:v.id,replayed:true});}
  return json({id:v.id},201);
 }catch(e){console.error(e);return json({error:'Chưa lưu được lịch sử. Vui lòng thử lại; ghi nhận sẽ không bị nhân đôi.'},503);}
}
export async function DELETE(request:Request){
 if(!originOK(request))return json({error:'Yêu cầu không hợp lệ.'},403);
 const id=new URL(request.url).searchParams.get('id');if(!id||id.length>100)return json({error:'Mã lịch sử không hợp lệ.'},400);
 try{const result=await db().prepare('DELETE FROM seller_visits WHERE id=?').bind(id).run();return result.meta.changes?json({ok:true}):json({error:'Lịch sử này không còn tồn tại.'},404);}catch(e){console.error(e);return json({error:'Chưa xóa được lịch sử.'},503);}
}
