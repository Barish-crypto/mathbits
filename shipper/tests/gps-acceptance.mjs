const authenticatedFetch=globalThis.fetch;globalThis.fetch=(url,options={})=>authenticatedFetch(url,{...options,headers:{Cookie:'__sites_local_auth=1',...options.headers}});
import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:5173';const ids=[];let checks=0;
async function call(method,data,id){const r=await fetch(base+'/api/points'+(id?'?id='+id:''),{method,headers:{'Content-Type':'application/json',origin:base},body:data?JSON.stringify(data):undefined});return {status:r.status,data:await r.json()};}
const point={name:'TEST GPS acceptance',address:'Test address',service:'SPX',latitude:10.7769,longitude:106.7009};
try{
 const before=await call('GET');assert.equal(before.status,200);for(const p of before.data.points)assert('latitude' in p&&'longitude' in p);checks++;
 let result=await call('POST',{point});assert.equal(result.status,201);ids.push(result.data.ids[0]);let saved=(await call('GET')).data.points.find(p=>p.id===ids[0]);assert.equal(saved.latitude,point.latitude);assert.equal(saved.longitude,point.longitude);checks++;
 assert.equal((await call('PUT',{id:ids[0],point:{...point,latitude:0,longitude:0}})).status,200);saved=(await call('GET')).data.points.find(p=>p.id===ids[0]);assert.equal(saved.latitude,0);assert.equal(saved.longitude,0);checks++;
 assert.equal((await call('PUT',{id:ids[0],point:{...point,latitude:91}})).status,400);assert.equal((await call('GET')).data.points.find(p=>p.id===ids[0]).latitude,0);checks++;
 assert.equal((await call('PUT',{id:ids[0],point:{...point,latitude:null,longitude:null}})).status,200);saved=(await call('GET')).data.points.find(p=>p.id===ids[0]);assert.equal(saved.latitude,null);assert.equal(saved.longitude,null);checks++;
 result=await call('POST',{backup:{version:1,points:[point,{name:'TEST legacy backup',address:'Test address',service:'Shopee'}]}});assert.equal(result.status,201);ids.push(...result.data.ids);const all=(await call('GET')).data.points;assert.equal(all.find(p=>p.id===result.data.ids[0]).latitude,point.latitude);assert.equal(all.find(p=>p.id===result.data.ids[1]).latitude,null);checks++;
 assert.equal((await call('POST',{point:{...point,longitude:'106'}})).status,400);checks++;
 for(const original of before.data.points){const after=(await call('GET')).data.points.find(p=>p.id===original.id);assert.deepEqual(after,original);}checks++;
 console.log('PASS: '+checks+' GPS acceptance groups (migration preservation, save, update, clear, invalid values, GPS and legacy backup)');
}finally{for(const id of ids)await call('DELETE',undefined,id);}
