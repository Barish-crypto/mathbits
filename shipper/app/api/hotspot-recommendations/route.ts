import {env} from 'cloudflare:workers';
import {validateRecommendations} from '@/lib/services/RecommendationService.mjs';
import {hasCoordinates,clusterSellers} from '@/lib/services/HotspotService.mjs';
const headers={'Cache-Control':'no-store'};
function db(){if(!env.DB)throw new Error('Database unavailable');return env.DB;}
function json(value:unknown,status=200){return Response.json(value,{status,headers});}
export async function GET(){try{
 const results=await db().batch([db().prepare('SELECT id,hotspot_key AS hotspotKey,name,score,predicted_30 AS predicted30,predicted_60 AS predicted60,confidence,created_at AS createdAt,expires_at AS expiresAt FROM hotspot_recommendations ORDER BY created_at DESC,id'),db().prepare('SELECT recommendation_id AS recommendationId,seller_id AS sellerId FROM hotspot_recommendation_sellers')]);
 const members=new Map<string,string[]>();for(const row of results[1].results as any[]){if(!members.has(row.recommendationId))members.set(row.recommendationId,[]);members.get(row.recommendationId)!.push(row.sellerId);}
 return json({recommendations:results[0].results.map((r:any)=>({...r,sellerIds:members.get(r.id)||[]}))});
}catch(e){console.error(e);return json({error:'Chưa tải được lịch sử đề xuất.'},503);}}
export async function POST(request:Request){
 const origin=request.headers.get('origin');if(origin&&origin!==new URL(request.url).origin)return json({error:'Yêu cầu không hợp lệ.'},403);
 let rows;try{const raw=await request.text();if(raw.length>200000)throw new Error('Dữ liệu quá lớn.');rows=validateRecommendations(JSON.parse(raw).recommendations);}catch(e){return json({error:(e as Error).message},400);}
 try{
  for(const r of rows){const ids=r.sellerIds;const sellers=(await db().prepare(`SELECT p.id,p.latitude,p.longitude,COUNT(v.id) AS meetingCount FROM points p LEFT JOIN seller_visits v ON v.seller_id=p.id WHERE p.id IN (SELECT value FROM json_each(?)) GROUP BY p.id`).bind(JSON.stringify(ids)).all()).results as any[];
   if(sellers.length!==ids.length||sellers.some(s=>!hasCoordinates(s))||clusterSellers(sellers).length!==1||!(sellers.filter(s=>s.meetingCount>=3).length>=2||sellers.some(s=>s.meetingCount>10)))return json({error:'Cụm chưa đủ dữ liệu để lưu đề xuất.'},400);
  }
  const now=Date.now(),stamp=new Date(now).toISOString(),expires=new Date(now+60*60000).toISOString(),windowStart=Math.floor(now/1800000),statements=[];
  for(const r of rows){statements.push(db().prepare('INSERT INTO hotspot_recommendations (id,hotspot_key,name,score,predicted_30,predicted_60,confidence,created_at,expires_at,window_start) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(hotspot_key,window_start) DO NOTHING').bind(crypto.randomUUID(),r.hotspotKey,r.name,r.score,r.predicted30,r.predicted60,r.confidence,stamp,expires,windowStart));statements.push(db().prepare('INSERT INTO hotspot_recommendation_sellers (recommendation_id,seller_id) SELECT r.id,j.value FROM hotspot_recommendations r,json_each(?) j WHERE r.hotspot_key=? AND r.window_start=? ON CONFLICT(recommendation_id,seller_id) DO NOTHING').bind(JSON.stringify(r.sellerIds),r.hotspotKey,windowStart));}
  if(statements.length)await db().batch(statements);
  return json({ok:true});
 }catch(e){console.error(e);return json({error:'Chưa lưu được lịch sử đề xuất. Điểm đứng vẫn có thể xem.'},503);}
}
