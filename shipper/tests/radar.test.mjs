import test from 'node:test';
import assert from 'node:assert/strict';
import {RadarService,RadarCache,trendFor} from '../lib/services/RadarService.mjs';
import {SellerScoringService} from '../lib/services/SellerScoringService.mjs';
import {HotspotService} from '../lib/services/HotspotService.mjs';
import {ActivityPredictionService} from '../lib/services/ActivityPredictionService.mjs';
const now=Date.parse('2026-10-08T02:00:00Z');
const sellers=[{id:'a',name:'A',address:'Đà Nẵng',latitude:16.07,longitude:108.15},{id:'b',name:'B',address:'Đà Nẵng',latitude:16.071,longitude:108.15}];
const visits=sellers.flatMap(s=>Array.from({length:8},(_,i)=>({id:s.id+i,sellerId:s.id,timestamp:new Date(now-(i+1)*7*86400000+60*60000).toISOString(),packageCount:5,waitingMinutes:2,groupedOrderCount:2,earning:null})));
const scored=sellers.map(s=>({...s,lastSeen:visits.filter(v=>v.sellerId===s.id)[0].timestamp,score:SellerScoringService.score(visits.filter(v=>v.sellerId===s.id),visits,now)}));
test('radar 0,30,60 reuses scores, projects activity and excludes future observations',()=>{
 const result=RadarService.project(scored,visits,now);assert.equal(result.rows.length,1);assert.equal(result.asOf,now);assert(result.rows[0].score60>result.rows[0].currentScore);assert(result.rows[0].score30>result.rows[0].currentScore);
 for(const [offset,list] of [[0,result.current],[30,result.in30],[60,result.in60]]){const at=now+offset*60000;const direct=HotspotService.build(scored.map(s=>({...s,activity:ActivityPredictionService.predict(visits.filter(v=>v.sellerId===s.id),at)})),at).filter(h=>h.eligible);assert.deepEqual(list,direct);for(const h of list)for(const s of h.members)assert.deepEqual(s.score,scored.find(p=>p.id===s.id).score);}
 assert.deepEqual(RadarService.project(scored,[...visits,{...visits[0],id:'future',timestamp:new Date(now+30*60000).toISOString()}],now),result);
});
test('radar empty/insufficient never invents supported hotspots',()=>{assert.deepEqual(RadarService.project([],[],now).rows,[]);const few=scored.map(s=>({...s,score:SellerScoringService.score(visits.filter(v=>v.sellerId===s.id).slice(0,1),[],now)}));assert.equal(RadarService.project(few,visits.filter(v=>v.id==='a0'||v.id==='b0'),now).rows.length,0);});
test('all trend boundaries, displayed integer delta',()=>{assert.deepEqual([-10,-9,-4,-3,0,3,4,9,10].map(d=>trendFor(50,50+d).level),['strong-fall','fall','fall','stable','stable','stable','rise','rise','strong-rise']);assert.equal(trendFor(50.49,53.5).delta,4);});
test('radar cache invalidates data/GPS/5min and preserves asOf within bucket',()=>{const c=new RadarCache(),at=Math.floor(now/300000)*300000;const a=c.get(scored,visits,1,at);assert.strictEqual(c.get(scored,visits,1,at+60000),a);assert.equal(c.computations,1);c.get(scored,visits,2,at);c.get(scored,visits,2,at,{latitude:16.07,longitude:108.15});c.get(scored,visits,2,at+300000);assert.equal(c.computations,4);});
