import test from 'node:test';
import assert from 'node:assert/strict';
import {SellerScoringService,frequencyScore,confidenceScore,consistencyScore,packageScore,waitScore,groupingScore,profitScore} from '../lib/services/SellerScoringService.mjs';
import {ActivityPredictionService,activityLabel,strongWindow} from '../lib/services/ActivityPredictionService.mjs';
import {HotspotService,clusterSellers,distanceKm,distanceMultiplier} from '../lib/services/HotspotService.mjs';
import {StatisticsService,formatDuration} from '../lib/services/StatisticsService.mjs';
import {AnalyticsCache} from '../lib/services/AnalyticsCache.mjs';
import {vietnamTime,decay,DAY} from '../lib/services/time.mjs';
import {validateVisit} from '../lib/seller-visits.mjs';
const now=Date.parse('2026-10-06T02:40:00Z'); // Tuesday 09:40 Vietnam
const visit=(timestamp=new Date(now).toISOString(),overrides={})=>({id:crypto.randomUUID(),sellerId:'a',timestamp,packageCount:3,waitingMinutes:4,distanceKm:null,earning:null,durationMinutes:null,deliveryArea:'',groupedOrderCount:1,quality:'normal',...overrides});
test('frequency counts distinct VN dates in rolling 30 days, ignores future and old history',()=>{
 assert.deepEqual([0,1,2,3,5,6,8,9,11,12,14,15].map(frequencyScore),[0,15,15,35,35,55,55,70,70,85,85,100]);
 const rows=[visit(),visit(),visit(new Date(now-DAY).toISOString()),visit(new Date(now-30*DAY).toISOString()),visit(new Date(now+DAY).toISOString())];
 const score=SellerScoringService.score(rows,rows,now);assert.equal(score.activeDays,2);assert.equal(score.components.frequency,15);assert.equal(score.count,4);
 const midnight=Date.parse('2026-10-06T17:01:00Z');assert.equal(SellerScoringService.score([visit('2026-10-06T16:59:00Z'),visit('2026-10-06T17:00:00Z')],[],midnight).activeDays,2);
});
test('confidence applies exact adjustment and a single exceptional trip cannot score high',()=>{
 assert.deepEqual([0,1,2,3,4,6,7,10,11].map(confidenceScore),[0,.2,.4,.4,.6,.6,.8,.8,1]);
 const s=SellerScoringService.score([visit(undefined,{packageCount:5,waitingMinutes:0,groupedOrderCount:3})],[],now);assert.equal(s.adjusted,s.raw*.6);assert(s.adjusted<=60);assert(s.insufficient);
});
test('all component threshold boundaries including missing wait and fractional averages',()=>{
 assert.deepEqual([null,0,3,3.1,5,5.1,8,8.1,12,12.1].map(waitScore),[50,100,100,85,85,65,65,40,40,20]);
 assert.deepEqual([null,0,1,1.9,2,3,4,5].map(packageScore),[50,0,30,30,50,70,85,100]);
 assert.deepEqual([null,0,.1,.2,.4,.6].map(groupingScore),[50,20,40,60,80,100]);
 const s=SellerScoringService.score([visit(undefined,{waitingMinutes:null})],[],now);assert.equal(s.components.wait,50);assert.equal(s.components.profit,50);
});
test('consistency uses top two prescribed slots, outside slots remain denominator',()=>{
 const row=h=>visit(`2026-10-05T${String(h-7).padStart(2,'0')}:00:00Z`);
 assert.equal(consistencyScore([row(8),row(9),row(10)],now),100);
 assert.equal(consistencyScore([8,10,12,14,16,18].map(row),now),30);
 assert.equal(consistencyScore([visit('2026-10-05T22:00:00Z')],now),30); // 05h outside
});
test('recent trips outweigh old package, wait and grouping history with exponential decay',()=>{
 assert(Math.abs(decay(new Date(now-30*DAY).toISOString(),now)-Math.exp(-1))<1e-12);
 const s=SellerScoringService.score([visit(undefined,{packageCount:5,waitingMinutes:0,groupedOrderCount:2}),visit(new Date(now-90*DAY).toISOString(),{packageCount:1,waitingMinutes:30})],[],now);
 assert(s.averagePackages>4.8);assert(s.averageWait<2);assert(s.groupRate>.9);
});
test('profit uses personal percentiles for both hour and km, scale independent and ties neutral',()=>{
 const rows=Array.from({length:20},(_,i)=>visit(undefined,{earning:(i+1)*1000,distanceKm:1,durationMinutes:60}));
 assert.equal(profitScore([rows[19]],rows,now),100);assert.equal(profitScore([rows[0]],rows,now),15);assert.equal(profitScore([rows[10]],rows,now),60);
 const scaled=rows.map(v=>({...v,earning:v.earning*100}));assert.equal(profitScore([scaled[19]],scaled,now),100);
 assert.equal(profitScore([rows[0]],rows.slice(0,4),now),50);
 assert.equal(profitScore([visit(undefined,{earning:10000,distanceKm:0,durationMinutes:60})],rows,now),50);
 const ties=rows.map(v=>({...v,earning:10000}));assert.equal(profitScore([ties[0]],ties,now),60);
 const agedTies=ties.map((v,i)=>({...v,timestamp:new Date(now-i*DAY).toISOString()}));assert.equal(profitScore(agedTies,agedTies,now),60);
});
test('seller score applies all six weights exactly, bounded for empty and rich histories',()=>{
 const rows=Array.from({length:16},(_,i)=>visit(new Date(now-i*DAY).toISOString(),{packageCount:5,waitingMinutes:1,groupedOrderCount:2}));
 const s=SellerScoringService.score(rows,rows,now);assert.equal(s.raw,92.5);assert.equal(s.adjusted,92.5);assert.equal(s.confidence,1);
 const irregular=rows.map((v,i)=>({...v,timestamp:new Date(now-i*DAY-i*23).toISOString(),waitingMinutes:3}));const stable=SellerScoringService.score(irregular,irregular,now);assert.equal(stable.averagePackages,5);assert.equal(stable.averageWait,3);assert.equal(stable.components.packages,100);assert.equal(stable.components.wait,100);
 const empty=SellerScoringService.score([],[],now);assert(empty.insufficient);assert.equal(empty.confidence,0);assert(Number.isFinite(empty.adjusted));assert(empty.adjusted<40);
});
test('activity follows Vietnam weekday and nearby hour, deduplicates same-day visits',()=>{
 const rows=Array.from({length:8},(_,i)=>visit(new Date(now-i*7*DAY-10*60000).toISOString()));
 const predicted=ActivityPredictionService.predict(rows,now);assert(predicted.probability>.75);assert.equal(predicted.insufficient,false);
 const duplicated=ActivityPredictionService.predict([...rows,...rows,...rows],now);assert(Math.abs(duplicated.probability-predicted.probability)<1e-12);
 const night=ActivityPredictionService.predict(rows,now+10*3600000);assert(night.probability<predicted.probability);
 const tomorrow=ActivityPredictionService.predict(rows,now+DAY);assert(tomorrow.probability<predicted.probability);
 assert.equal(vietnamTime('2026-10-05T17:00:00Z').dayOfWeek,2);
});
test('activity is conservative with insufficient or old histories; labels and strong window are evidence based',()=>{
 assert.equal(ActivityPredictionService.predict([],now).probability,0);
 const one=ActivityPredictionService.predict([visit()],now);assert(one.insufficient);assert(one.probability<=.39);assert.equal(one.label,'Chưa đủ dữ liệu');
 const old=ActivityPredictionService.predict([visit(new Date(now-61*DAY).toISOString())],now);assert.equal(old.probability,0);
 const establishedOld=ActivityPredictionService.predict(Array.from({length:11},(_,i)=>visit(new Date(now-(61+i)*DAY).toISOString())),now);assert(establishedOld.insufficient);assert.equal(establishedOld.probability,0);
 assert.deepEqual([0,.2,.4,.6,.8,1].map(activityLabel),['Rất thấp','Thấp','Trung bình','Cao','Rất cao','Rất cao']);
 assert.equal(strongWindow([visit('2026-10-06T02:20:00Z'),visit('2026-10-06T02:45:00Z'),visit('2026-10-06T03:05:00Z')],now+3600000).label,'09:30–10:20');
});
const seller=(id,latitude=16.075,longitude=108.15,overrides={})=>({id,name:id,address:'Pickup '+id,latitude,longitude,lastSeen:new Date(now).toISOString(),score:{adjusted:90,confidence:1},activity:{probability:.9,insufficient:false,window:{from:540,to:660,label:'09:00–11:00'}},...overrides});
test('clustering merges nearby connected sellers once, separates remote and ignores invalid GPS',()=>{
 const rows=[seller('a'),seller('b',16.075,108.155),seller('c',16.075,108.160),seller('d',16.075,108.21),seller('none',null,null)];
 const groups=clusterSellers(rows);assert.equal(groups.length,2);assert.equal(groups[0].length,3);assert.equal(new Set(groups.flat().map(s=>s.id)).size,4);
 assert(distanceKm(rows[0],rows[1])<.8);assert.equal(distanceKm(rows[0],rows[0]),0);
});
test('distance multiplier uses mild prescribed boundaries',()=>{
 assert.deepEqual([null,0,.99,1,2.99,3,5,5.01,8,8.01].map(distanceMultiplier),[1,1.1,1.1,1.05,1.05,1,1,.9,.9,.75]);
});
test('hotspots aggregate adjusted score activity recency, no fake high from weak evidence, explain recommendations',()=>{
 const rows=[seller('a'),seller('b',16.075,108.151)];const h=HotspotService.build(rows,now)[0];assert.equal(h.raw,162);assert.equal(h.members.length,2);assert.equal(h.activeCount,2);assert.equal(h.strongCount,2);assert(h.eligible);assert(h.explanations[0].includes('2'));
 assert.equal(h.predictedUntil,'11:00');assert.equal(HotspotService.build(rows,now+10*3600000)[0].predictedUntil,null);
 const old=HotspotService.build(rows.map(s=>({...s,lastSeen:new Date(now-30*DAY).toISOString()})),now)[0];assert(Math.abs(old.raw/h.raw-Math.exp(-1))<1e-12);
 const insufficient=seller('new',undefined,undefined,{score:{adjusted:50,confidence:.2},activity:{probability:.3,insufficient:true,window:null}});const low=HotspotService.build([insufficient],now)[0];assert(!low.eligible);assert.equal(low.level,'Chưa đủ dữ liệu');assert(low.score<40);
 const single=HotspotService.build([seller('a',undefined,undefined,{score:{adjusted:90,confidence:.8}})],now)[0];assert(!single.eligible);
 assert(HotspotService.build([seller('a')],now)[0].eligible);
 assert.equal(HotspotService.build([seller('no-history',undefined,undefined,{lastSeen:null})],now).length,0);
 const boosted=HotspotService.build(rows,now,{latitude:16.075,longitude:108.15})[0];assert(Math.abs(boosted.score/h.score-1.1)<1e-12);
});
test('strong remote area remains ahead of very weak nearby area',()=>{
 const strong=[seller('a',16,108.15),seller('b',16,108.151),seller('c',16,108.152)],weak=seller('weak',16.1,108.15,{score:{adjusted:30,confidence:1},activity:{probability:.4,insufficient:false,window:null}});
 assert.equal(HotspotService.build([...strong,weak],now,{latitude:16.1,longitude:108.15})[0].members.length,3);
});
test('analytics cache reuses renders and minute changes, invalidates visit/seller revision day and slot',()=>{
 const cache=new AnalyticsCache(),data={sellers:[{id:'a',name:'a',address:'a',latitude:null,longitude:null}],visits:[visit()]};
 const a=cache.get(data,1,now);assert.equal(cache.get(data,1,now+60000),a);assert.equal(cache.computations,1);
 assert.notEqual(cache.get(data,2,now),a);cache.get(data,2,now+2*3600000);cache.get(data,2,now+DAY);assert.equal(cache.computations,4);
});
test('daily stats distinguish visit rankings from complete shift net, weighted duration and charts',()=>{
 const rows=[visit(undefined,{earning:60000,durationMinutes:60,distanceKm:5,deliveryArea:'Hải Châu'}),visit(undefined,{sellerId:'b',earning:40000,durationMinutes:20,distanceKm:3,deliveryArea:'Sơn Trà'}),visit(undefined,{sellerId:'a'})];
 const shifts=[{status:'completed',started_at:new Date(now-3600000).toISOString(),ended_at:new Date(now).toISOString(),start_km:0,end_km:20,income:100000,fuel:20000,orders:5}];
 const d=StatisticsService.daily(rows,[{id:'a',name:'A'},{id:'b',name:'B'}],shifts,now);assert.equal(d.bestSeller.label,'B');assert.equal(d.bestArea.label,'Sơn Trà');assert.equal(d.shiftTotals.netPerHour,80000);assert.equal(d.visitIncome,100000);assert.equal(d.shiftTotals.income,100000);assert.equal(d.measured,2);
 const c=StatisticsService.charts(rows,7,now);assert.equal(c.hours[9],3);assert.equal(c.weekdays[2],3);assert.equal(c.days.length,7);assert.equal(c.days.at(-1).count,3);
 assert.equal(formatDuration(485),'8h05');assert.equal(formatDuration(0),'0h00');assert.equal(d.visitKm,8);assert.equal(d.visitMinutes,80);
});
test('visit validation derives time and forbids customer fields, supports optional metrics and GPS',()=>{
 const v=validateVisit(visit(undefined,{latitude:16,longitude:108,quality:'good'}),now);assert.equal(v.hour,9);assert.equal(v.dayOfWeek,2);assert.equal(v.latitude,16);assert.equal(v.distanceKm,null);
 assert.throws(()=>validateVisit(visit(undefined,{customerPhone:'0901234567'}),now),/khách hàng/);
 assert.throws(()=>validateVisit(visit(undefined,{timestamp:'2026-02-30T02:00:00Z'}),now),/Ngày/);
 assert.throws(()=>validateVisit(visit(undefined,{waitingMinutes:-1}),now));assert.throws(()=>validateVisit(visit(undefined,{packageCount:1.5}),now));assert.throws(()=>validateVisit(visit(undefined,{latitude:16}),now));assert.throws(()=>validateVisit(visit(undefined,{timestamp:'2026-10-08T00:00:00Z'}),now));assert.throws(()=>validateVisit(visit(undefined,{timestamp:'2026-10-06T09:00:00'}),now));
});
