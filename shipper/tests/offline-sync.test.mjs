import test from 'node:test';
import assert from 'node:assert/strict';
import {privateFetch,setOfflineOwner,flushQueue,syncStatus,clearPrivateCache,exportPrivateCache} from '../lib/offline-client.ts';
test('durable account cache queues offline seller and visit, replays once and rejects changed session',async()=>{
 const rows=new Map(),events=new EventTarget(),storage=new Map();let online=true,session='A',sent=0;
 globalThis.window=events;globalThis.location={origin:'https://shipper.test'};globalThis.localStorage={getItem:k=>storage.get(k)||null,removeItem:k=>storage.delete(k),setItem:(k,v)=>storage.set(k,v)};Object.defineProperty(globalThis.navigator,'onLine',{configurable:true,get:()=>online});
 globalThis.indexedDB={open(){const r={};queueMicrotask(()=>{r.result={close(){},transaction(){const tx={objectStore(){return {get(id){const request={};queueMicrotask(()=>{request.result=structuredClone(rows.get(id));request.onsuccess?.();tx.oncomplete?.();});return request;},put(value){rows.set(value.id,structuredClone(value));queueMicrotask(()=>tx.oncomplete?.());},delete(id){rows.delete(id);},clear(){rows.clear();queueMicrotask(()=>tx.oncomplete?.());}};}};return tx;}};r.onsuccess?.();});return r;}};
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async(path,options={})=>{if(!online)throw new TypeError('Offline');if(path.startsWith('/api/account'))return Response.json({user:{id:session}});if(path==='/api/points')return Response.json({points:[]});if(path==='/api/sellers')return Response.json({sellers:[],visits:[]});if(path==='/api/sync'){sent++;const op=JSON.parse(options.body).operations[0];return Response.json({results:[{id:op.id,status:201,body:{id:op.body.id||op.body.visit.id}}]});}throw new Error('Unexpected endpoint '+path);};
 try{setOfflineOwner('A','1'.repeat(64));await privateFetch('/api/points');await privateFetch('/api/sellers');online=false;
 const added=await privateFetch('/api/points',{method:'POST',body:JSON.stringify({point:{name:'Offline shop',address:'Đà Nẵng',service:'SPX'}})}),result=await added.json();assert(result.pending);assert.match(result.id,/^[0-9a-f-]{36}$/);
 const visit={id:crypto.randomUUID(),sellerId:result.id,timestamp:new Date().toISOString(),packageCount:2};await privateFetch('/api/seller-visits',{method:'POST',body:JSON.stringify({visit})});assert.equal((await syncStatus()).pending,2);
 const cached=await (await privateFetch('/api/sellers')).json();assert.equal(cached.sellers.length,1);assert.equal(cached.visits.length,1);await privateFetch('/api/sellers');assert.equal((await exportPrivateCache()).responses['/api/sellers'].visits.length,1);
 online=true;await flushQueue();assert.equal((await syncStatus()).pending,0);assert.equal(sent,2);await flushQueue();assert.equal(sent,2);
 online=false;await privateFetch('/api/seller-visits',{method:'POST',body:JSON.stringify({visit:{...visit,id:crypto.randomUUID()}})});online=true;session='B';await assert.rejects(flushQueue(),/Phiên đăng nhập/);assert.equal(sent,2);assert.equal((await syncStatus()).pending,1);await assert.rejects(privateFetch('/api/sellers'),/Phiên đăng nhập/);
 const before=rows.size;assert(!JSON.stringify([...rows.values()]).includes('Offline shop'));await clearPrivateCache();assert.equal(rows.size,before);setOfflineOwner('B','2'.repeat(64));assert.equal((await exportPrivateCache()).operations.length,0);setOfflineOwner('A','1'.repeat(64));assert.equal((await exportPrivateCache()).operations.length,1);
 }finally{globalThis.fetch=originalFetch;}
});
