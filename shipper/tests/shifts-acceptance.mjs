const authenticatedFetch=globalThis.fetch;globalThis.fetch=(url,options={})=>authenticatedFetch(url,{...options,headers:{Cookie:'__sites_local_auth=1',...options.headers}});
import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:5173';const ids=[];let pointId;let checks=0;
async function call(method,path,data,origin=base){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',origin},body:data?JSON.stringify(data):undefined});const raw=await r.text();let body;try{body=JSON.parse(raw);}catch{body={error:raw};}return {status:r.status,data:body};}
const timestamp=Date.now();const started_at=new Date(timestamp-13*3600000).toISOString();const ended_at=new Date(timestamp-3600000).toISOString();const start={started_at,start_km:1000,area:'Nhiều khu vực'};const end={ended_at,end_km:1200,income:400000,fuel:100000,orders:25,area:'Nhiều khu vực'};
try{
 const original=(await call('GET','/api/points')).data.points;
 assert.equal((await call('GET','/api/shifts')).status,200);checks++;
 assert.equal((await call('POST','/api/shifts',{action:'start',shift:{...start,start_km:-1}})).status,400);checks++;
 let r=await call('POST','/api/shifts',{action:'start',shift:start});assert.equal(r.status,201);ids.push(r.data.id);const shift=ids[0];assert.equal((await call('POST','/api/shifts',{action:'start',shift:start})).status,409);checks++;
 let data=(await call('GET','/api/shifts')).data;assert.equal(data.shifts.find(s=>s.id===shift).start_km,1000);checks++;
 r=await call('POST','/api/points',{point:{name:'TEST Wait shop',address:'Test address',service:'ShopeeFood'}});assert.equal(r.status,201);pointId=r.data.ids[0];
 r=await call('POST','/api/shifts',{action:'wait',shift_id:shift,wait:{minutes:15,area:'Hải Châu',point_id:pointId}});assert.equal(r.status,201);const waitId=r.data.id;assert.equal((await call('POST','/api/shifts',{action:'wait',shift_id:shift,wait:{minutes:0,area:'Hải Châu'}})).status,400);checks++;
 assert.equal((await call('POST','/api/shifts',{action:'wait',shift_id:shift,wait:{minutes:10,area:'Hải Châu',point_id:'missing'}})).status,400);checks++;
 assert.equal((await call('PUT','/api/shifts',{id:shift,shift:{...end,ended_at:new Date(Date.parse(started_at)+10*60000).toISOString()}})).status,400);assert.equal((await call('PUT','/api/shifts',{id:shift,shift:{...end,end_km:900}})).status,400);assert.equal((await call('GET','/api/shifts')).data.shifts.find(s=>s.id===shift).status,'active');checks++;
 assert.equal((await call('PUT','/api/shifts',{id:shift,shift:end})).status,200);data=(await call('GET','/api/shifts')).data;let saved=data.shifts.find(s=>s.id===shift);assert.equal(saved.status,'completed');assert.equal(saved.income-saved.fuel,300000);assert.equal((saved.income-saved.fuel)/((Date.parse(saved.ended_at)-Date.parse(saved.started_at))/3600000),25000);checks++;
 assert.equal((await call('POST','/api/shifts',{action:'wait',shift_id:shift,wait:{minutes:10,area:'Hải Châu'}})).status,409);checks++;
 assert.equal((await call('PUT','/api/shifts',{id:shift,shift:{...end,income:500000,area:'Hải Châu'}})).status,200);saved=(await call('GET','/api/shifts')).data.shifts.find(s=>s.id===shift);assert.equal(saved.area,'Hải Châu');assert.equal(saved.income,500000);checks++;
 await call('DELETE','/api/points?id='+pointId);pointId=null;const wait=(await call('GET','/api/shifts')).data.waits.find(w=>w.id===waitId);assert.equal(wait.point_id,null);assert.equal(wait.point_name,'TEST Wait shop');checks++;
 const race=await Promise.all([call('POST','/api/shifts',{action:'start',shift:start}),call('POST','/api/shifts',{action:'start',shift:start})]);assert.deepEqual(race.map(r=>r.status).sort(),[201,409]);ids.push(...race.filter(r=>r.status===201).map(r=>r.data.id));checks++;
 assert.equal((await call('POST','/api/shifts',{action:'start',shift:start},'https://evil.example')).status,403);checks++;
 assert.equal((await call('DELETE','/api/shifts?id='+shift)).status,200);assert(!(await call('GET','/api/shifts')).data.waits.some(w=>w.shift_id===shift));checks++;
 const after=(await call('GET','/api/points')).data.points;for(const p of original)assert.deepEqual(after.find(row=>row.id===p.id),p);checks++;
 console.log('PASS: '+checks+' journal acceptance groups (single active shift, concurrent start, persistence, waits, validation, completion, correction, cascade, legacy data)');
}finally{for(const id of ids)await call('DELETE','/api/shifts?id='+id);if(pointId)await call('DELETE','/api/points?id='+pointId);}
