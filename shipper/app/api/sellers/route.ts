import {ownedEndpoint,privateDatabase} from '@/lib/server/private-database';
import { env } from 'cloudflare:workers';
const headers={'Cache-Control':'no-store'};
function db(){return privateDatabase(env.DB);}
async function GETImpl(){
 try{
  const result=await db().batch([
   db().prepare(`SELECT p.id,p.name,p.address,p.latitude,p.longitude,p.notes,p.service,p.updated_at,
    COUNT(v.id) AS meetingCount,MIN(v.timestamp) AS firstSeen,MAX(v.timestamp) AS lastSeen,
    COALESCE(SUM(CASE WHEN v.details_recorded=1 THEN v.package_count ELSE 0 END),0) AS totalPackages,COALESCE(SUM(v.waiting_minutes),0) AS totalWaitingMinutes,
    COALESCE(SUM(CASE WHEN v.grouped_order_count>=2 THEN 1 ELSE 0 END),0) AS groupedVisits,
    COALESCE(SUM(CASE WHEN v.quality='good' THEN 1 ELSE 0 END),0) AS goodTrips,
    COALESCE(SUM(CASE WHEN v.quality='bad' THEN 1 ELSE 0 END),0) AS badTrips
    FROM points p LEFT JOIN seller_visits v ON v.seller_id=p.id AND v.owner_id=p.owner_id AND v.deleted_at IS NULL WHERE p.owner_id=:owner AND p.deleted_at IS NULL GROUP BY p.id ORDER BY p.name,p.id`),
   db().prepare(`SELECT id,seller_id AS sellerId,timestamp,day_of_week AS dayOfWeek,hour,package_count AS packageCount,waiting_minutes AS waitingMinutes,
    delivery_area AS deliveryArea,distance_km AS distanceKm,earning,duration_minutes AS durationMinutes,grouped_order_count AS groupedOrderCount,quality,latitude,longitude,details_recorded AS detailsRecorded,gps_accuracy AS gpsAccuracy,gps_timestamp AS gpsTimestamp
    FROM seller_visits WHERE owner_id=:owner AND deleted_at IS NULL ORDER BY timestamp DESC,id`)
  ]);
  return Response.json({sellers:result[0].results,visits:result[1].results},{headers});
 }catch{console.error('Private operation failed');return Response.json({error:'Không tải được lịch sử seller. Danh bạ cũ vẫn được giữ nguyên.'},{status:503,headers});}
}

export const GET=ownedEndpoint(GETImpl);
