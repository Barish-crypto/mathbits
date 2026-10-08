import {env} from 'cloudflare:workers';
import {ownedEndpoint,actor,withOffline} from '@/lib/server/private-database';
import * as points from '../points/route';
import * as visits from '../seller-visits/route';
import * as shifts from '../shifts/route';
import * as standing from '../standing-sessions/route';
import * as recommendations from '../hotspot-recommendations/route';
const routes:Record<string,any>={'/api/points':points,'/api/seller-visits':visits,'/api/shifts':shifts,'/api/standing-sessions':standing,'/api/hotspot-recommendations':recommendations};
const tables:Record<string,string>={'/api/points':'points','/api/seller-visits':'seller_visits','/api/shifts':'shifts','/api/standing-sessions':'standing_sessions'};
export const POST=ownedEndpoint(async(request:Request)=>{
 const text=await request.text();if(text.length>200000)return Response.json({error:'Hàng đợi quá lớn.'},{status:413});
 let input:any;try{input=JSON.parse(text);}catch{return Response.json({error:'Dữ liệu không hợp lệ.'},{status:400});}
 if(input.expectedAccountId&&input.expectedAccountId!==actor().id)return Response.json({error:'Phiên đăng nhập đã thay đổi.'},{status:403});
 if(!Array.isArray(input.operations)||input.operations.length>20)return Response.json({error:'Tối đa 20 thao tác mỗi lượt.'},{status:400});
 const results=[];
 for(const op of input.operations){
  const url=new URL(op.path||'',request.url),handler=routes[url.pathname]?.[op.method],stamp=Date.parse(op.occurredAt);
  if(!handler||!['POST','PUT','DELETE'].includes(op.method)||!/^[-a-zA-Z0-9]{16,100}$/.test(op.id||'')||!Number.isFinite(stamp)||stamp>Date.now()+60000)return Response.json({error:'Thao tác không hợp lệ.'},{status:400});
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([op.path,op.method,op.body,op.occurredAt]))),fingerprint=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  const previous=await env.DB!.prepare('SELECT result FROM sync_receipts WHERE owner_id=? AND operation_id=?').bind(actor().id,op.id).first<{result:string}>();
  if(previous){const receipt=JSON.parse(previous.result);results.push(receipt.fingerprint===fingerprint?receipt:{id:op.id,status:409,body:{error:'Mã thao tác đã được sử dụng.'}});continue;}
  const table=tables[url.pathname],id=op.body?.id||op.body?.visit?.id||op.body?.session?.id||url.searchParams.get('id');
  if(table&&id&&op.method!=='POST'){
   const row=await env.DB!.prepare(`SELECT updated_at,deleted_at FROM ${table} WHERE id=? AND owner_id=?`).bind(id,actor().id).first<{updated_at:string;deleted_at:string|null}>();
   if(row&&(row.deleted_at||Date.parse(row.updated_at)>stamp)){results.push({id:op.id,status:409,body:{error:'Dữ liệu đã thay đổi trên thiết bị khác. Bản nhập vẫn được giữ để đối chiếu.'}});continue;}
  }
  const response=await withOffline<Response>(()=>handler(new Request(url,{method:op.method,headers:{'Content-Type':'application/json'},body:op.body===undefined?undefined:JSON.stringify(op.body)})),new Date(stamp).toISOString());
  const body=await response.json(),receipt={id:op.id,status:response.status,body,fingerprint};
  if(response.ok)await env.DB!.prepare('INSERT INTO sync_receipts(owner_id,operation_id,result,created_at) VALUES(?,?,?,?) ON CONFLICT(owner_id,operation_id) DO NOTHING').bind(actor().id,op.id,JSON.stringify(receipt),new Date().toISOString()).run();
  results.push(receipt);if(!response.ok)break;
 }
 return Response.json({results},{headers:{'Cache-Control':'no-store'}});
});
