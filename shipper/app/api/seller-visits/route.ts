import {ownedEndpoint,privateDatabase,actor} from '@/lib/server/private-database';
import { env } from 'cloudflare:workers';
import { validateVisit } from '@/lib/seller-visits.mjs';
import {hasCoordinates,distanceKm} from '@/lib/services/HotspotService.mjs';
const headers={'Cache-Control':'no-store'};
function db(){return privateDatabase(env.DB);}
function json(data:unknown,status=200){return Response.json(data,{status,headers});}
function originOK(request:Request){const origin=request.headers.get('origin');return !origin||origin===new URL(request.url).origin;}
const insert=`INSERT INTO seller_visits (owner_id,created_at,id,seller_id,timestamp,day_of_week,hour,package_count,waiting_minutes,delivery_area,distance_km,earning,duration_minutes,grouped_order_count,quality,latitude,longitude,details_recorded,gps_accuracy,gps_timestamp) VALUES (:owner,:stamp,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`;
async function POSTImpl(request:Request){
 if(!originOK(request))return json({error:'Yêu cầu không hợp lệ.'},403);
 let v,rawVisit;try{const raw=await request.text();if(raw.length>10000)throw new Error('Dữ liệu quá lớn.');rawVisit=JSON.parse(raw).visit;v=validateVisit(rawVisit,Date.now(),true);}catch(e){return json({error:(e as Error).message},400);}
 try{
  const replay=await db().prepare('SELECT seller_id FROM seller_visits WHERE owner_id=:owner AND deleted_at IS NULL AND id=?').bind(v.id).first<{seller_id:string}>();if(replay)return replay.seller_id===v.sellerId?json({id:v.id,replayed:true}):json({error:'Mã ghi nhận đã được sử dụng.'},409);
  try{v=validateVisit(rawVisit,Date.now(),actor().offline);}catch(e){return json({error:(e as Error).message},400);}
  const seller=await db().prepare('SELECT id,latitude,longitude FROM points WHERE owner_id=:owner AND deleted_at IS NULL AND id=?').bind(v.sellerId).first();if(!seller)return json({error:'Seller này không còn trong danh bạ.'},404);
  if(v.detailsRecorded===0&&(!hasCoordinates(seller)||distanceKm(seller,v)>.25))return json({error:'Shop nằm ngoài phạm vi ghi +1; hãy mở biểu mẫu ghi nhận.'},400);
  const result=await db().prepare(insert).bind(v.id,v.sellerId,v.timestamp,v.dayOfWeek,v.hour,v.packageCount,v.waitingMinutes,v.deliveryArea,v.distanceKm,v.earning,v.durationMinutes,v.groupedOrderCount,v.quality,v.latitude,v.longitude,v.detailsRecorded,v.gpsAccuracy,v.gpsTimestamp).run();
  if(!result.meta.changes){const previous=await db().prepare('SELECT seller_id FROM seller_visits WHERE owner_id=:owner AND deleted_at IS NULL AND id=?').bind(v.id).first<{seller_id:string}>();if(previous?.seller_id!==v.sellerId)return json({error:'Mã ghi nhận đã được sử dụng.'},409);return json({id:v.id,replayed:true});}
  return json({id:v.id},201);
 }catch{console.error('Private operation failed');return json({error:'Chưa lưu được lịch sử. Vui lòng thử lại; ghi nhận sẽ không bị nhân đôi.'},503);}
}
async function PUTImpl(request:Request){
 if(!originOK(request))return json({error:'Yêu cầu không hợp lệ.'},403);
 let v;try{const raw=await request.text();if(raw.length>10000)throw new Error('Dữ liệu quá lớn.');v=validateVisit(JSON.parse(raw).visit);if(v.detailsRecorded!==1)throw new Error('Bổ sung cần ghi số liệu chi tiết.');}catch(e){return json({error:(e as Error).message},400);}
 try{
  const previous=await db().prepare('SELECT seller_id,timestamp FROM seller_visits WHERE owner_id=:owner AND deleted_at IS NULL AND id=?').bind(v.id).first<{seller_id:string;timestamp:string}>();
  if(!previous)return json({error:'Lần gặp này không còn tồn tại.'},404);
  if(previous.seller_id!==v.sellerId||previous.timestamp!==v.timestamp)return json({error:'Không đổi shop hoặc thời điểm của lần gặp; chỉ bổ sung số liệu.'},409);
  await db().prepare('UPDATE seller_visits SET package_count=?,waiting_minutes=?,delivery_area=?,distance_km=?,earning=?,duration_minutes=?,grouped_order_count=?,quality=?,details_recorded=1,updated_at=:stamp,row_version=row_version+1 WHERE owner_id=:owner AND deleted_at IS NULL AND id=?').bind(v.packageCount,v.waitingMinutes,v.deliveryArea,v.distanceKm,v.earning,v.durationMinutes,v.groupedOrderCount,v.quality,v.id).run();
  return json({id:v.id});
 }catch{console.error('Private operation failed');return json({error:'Chưa bổ sung được. Thông tin vẫn được giữ trong biểu mẫu.'},503);}
}
async function DELETEImpl(request:Request){
 if(!originOK(request))return json({error:'Yêu cầu không hợp lệ.'},403);
 const id=new URL(request.url).searchParams.get('id');if(!id||id.length>100)return json({error:'Mã lịch sử không hợp lệ.'},400);
 try{const result=await db().prepare('UPDATE seller_visits SET deleted_at=:stamp,updated_at=:stamp,row_version=row_version+1 WHERE owner_id=:owner AND deleted_at IS NULL AND id=?').bind(id).run();return result.meta.changes?json({ok:true}):json({error:'Lịch sử này không còn tồn tại.'},404);}catch{console.error('Private operation failed');return json({error:'Chưa xóa được lịch sử.'},503);}
}

export const POST=ownedEndpoint(POSTImpl);
export const PUT=ownedEndpoint(PUTImpl);
export const DELETE=ownedEndpoint(DELETEImpl);
