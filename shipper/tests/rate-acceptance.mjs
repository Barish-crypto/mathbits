import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:5173';let limited=false;
for(let i=0;i<31;i++){const r=await fetch(base+'/api/me/intelligence',{headers:{Cookie:'__sites_local_auth=R'}});assert([200,429].includes(r.status));limited||=r.status===429;}
assert(limited);const other=await fetch(base+'/api/me/intelligence',{headers:{Cookie:'__sites_local_auth=B'}});assert.equal(other.status,200);
console.log('PASS: 1 rate-limit integration group (server rejects excess calls without limiting another account)');
