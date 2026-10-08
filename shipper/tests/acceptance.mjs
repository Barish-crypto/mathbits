const authenticatedFetch=globalThis.fetch;globalThis.fetch=(url,options={})=>authenticatedFetch(url,{...options,headers:{Cookie:'__sites_local_auth=1',...options.headers}});
import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:5173';
const ids=[];let checks=0;
async function call(method,path='',data,origin){const r=await fetch(base+'/api/points'+path,{method,headers:{'Content-Type':'application/json',origin:origin||base},body:data?JSON.stringify(data):undefined});return {status:r.status,data:await r.text().then(x=>{try{return JSON.parse(x);}catch{return {error:x};}})};}
try{
 const p={name:'TEST nghiệm thu',address:'12 Nguyễn Huệ',phone:'0901234567',notes:'Kiểm thử tự động',service:'SPX'};
 let r=await call('POST','',{point:p});assert.equal(r.status,201);ids.push(r.data.ids[0]);checks++;
 r=await call('GET');assert(r.data.points.some(x=>x.id===ids[0]&&x.name===p.name));checks++;
 r=await call('PUT','',{id:ids[0],point:{...p,name:'TEST đã sửa'}});assert.equal(r.status,200);r=await call('GET');assert.equal(r.data.points.find(x=>x.id===ids[0]).name,'TEST đã sửa');checks++;
 assert.equal((await call('POST','',{point:{...p,name:''}})).status,400);checks++;
 assert.equal((await call('POST','',{point:p},'https://evil.example')).status,403);checks++;
 assert.equal((await call('POST','',{backup:{version:1,points:[p,{...p,address:''}]}})).status,400);checks++;
 r=await call('POST','',{backup:{version:1,points:[p,{...p,service:'ShopeeFood'}]}});assert.equal(r.status,201);ids.push(...r.data.ids);checks++;
 assert.equal((await call('PUT','',{id:'missing',point:p})).status,404);checks++;
 r=await call('DELETE','?id='+ids[0]);assert.equal(r.status,200);assert.equal((await call('DELETE','?id='+ids[0])).status,404);checks++;
 for(const path of ['/','/manifest.webmanifest','/sw.js','/offline.html','/icon.svg'])assert.equal((await fetch(base+path)).status,200);checks++;
 console.log('PASS: '+checks+' acceptance groups (CRUD, persistence, validation, atomic import, origin, PWA assets)');
}finally{for(const id of ids)await call('DELETE','?id='+encodeURIComponent(id));}
