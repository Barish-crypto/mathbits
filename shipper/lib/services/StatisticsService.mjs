import { validHistory, vietnamTime, slot, slotLabel } from './time.mjs';
import { summarize } from '../shifts.mjs';
import {clusterSellers} from './HotspotService.mjs';
import {RecommendationService} from './RecommendationService.mjs';
export function formatDuration(minutes) { const rounded=Math.max(0,Math.round(minutes));return `${Math.floor(rounded/60)}h${String(rounded%60).padStart(2,'0')}`; }
export class StatisticsService {
  static performance(visits,sellers,recommendations=[],days=7,now=Date.now()) {
    const cutoff=days?vietnamTime(now-(days-1)*86400000).date:null;
    const inPeriod=stamp=>!cutoff||vietnamTime(stamp).date>=cutoff;
    const rows=validHistory(visits,now).filter(v=>inPeriod(v.timestamp));
    const clusters=clusterSellers(sellers),clusterBySeller=new Map();
    for(const members of clusters){const anchor=[...members].sort((a,b)=>a.name.localeCompare(b.name,'vi'))[0];for(const s of members)clusterBySeller.set(s.id,{key:members.map(s=>s.id).sort().join('|'),label:'Quanh '+anchor.name});}
    const measured=rows.filter(v=>typeof v.earning==='number'&&v.durationMinutes>0),groups=new Map();
    for(const v of measured){const cluster=clusterBySeller.get(v.sellerId),seller=sellers.find(s=>s.id===v.sellerId);const labels=[['seller',v.sellerId,seller?.name||'Seller đã xóa'],['slot',slotLabel(slot(vietnamTime(v.timestamp).hour)),slotLabel(slot(vietnamTime(v.timestamp).hour))]];if(cluster)labels.push(['hotspot',cluster.key,cluster.label]);for(const [kind,key,label] of labels){const id=kind+'|'+key,g=groups.get(id)||{kind,key,label,earning:0,minutes:0,count:0};g.earning+=v.earning;g.minutes+=v.durationMinutes;g.count++;groups.set(id,g);}}
    const best=kind=>[...groups.values()].filter(g=>g.kind===kind).map(g=>({...g,perHour:g.earning/g.minutes*60})).sort((a,b)=>b.perHour-a.perHour||b.count-a.count)[0]||null;
    // Match all exposures before filtering: a visit must never credit multiple windows across period boundaries.
    const evaluated=RecommendationService.evaluate(recommendations,visits,now).filter(r=>inPeriod(r.createdAt));
    const feedback=new Map();for(const r of evaluated){const g=feedback.get(r.hotspotKey)||{key:r.hotspotKey,name:r.name,shown:0,useful:0,evaluated:0,pending:0};g.shown++;if(r.useful)g.useful++;if(r.pending)g.pending++;else g.evaluated++;feedback.set(r.hotspotKey,g);}
    return {visits:rows.length,measured:measured.length,bestSeller:best('seller'),bestHotspot:best('hotspot'),bestSlot:best('slot'),feedback:[...feedback.values()].map(g=>({...g,rate:g.evaluated?g.useful/g.evaluated:null})).sort((a,b)=>b.useful-a.useful||b.evaluated-a.evaluated||a.name.localeCompare(b.name,'vi'))};
  }
  static charts(visits,days,now=Date.now()) {
    const rows=validHistory(visits,now,days),hours=Array(24).fill(0),weekdays=Array(7).fill(0),dates=new Map();
    for(let offset=days-1;offset>=0;offset--)dates.set(vietnamTime(new Date(now).getTime()-offset*86400000).date,0);
    for(const v of rows){const t=vietnamTime(v.timestamp);hours[t.hour]++;weekdays[t.dayOfWeek]++;if(dates.has(t.date))dates.set(t.date,dates.get(t.date)+1);}
    return {hours,weekdays,days:[...dates].map(([date,count])=>({date,count}))};
  }
  static daily(visits,sellers,shifts=[],now=Date.now()) {
    const today=vietnamTime(now).date,rows=validHistory(visits,now).filter(v=>vietnamTime(v.timestamp).date===today);
    const completed=shifts.filter(s=>s.status==='completed'&&vietnamTime(s.started_at).date===today),shiftTotals=summarize(completed);
    const measured=rows.filter(v=>v.earning!==null&&v.durationMinutes>0),groups=new Map();
    for(const v of measured){for(const [kind,label] of [['seller',v.sellerId],['area',v.deliveryArea||'Chưa ghi khu giao'],['slot',slotLabel(slot(vietnamTime(v.timestamp).hour))]]){const key=kind+'|'+label,g=groups.get(key)||{kind,label,earning:0,minutes:0,count:0};g.earning+=v.earning;g.minutes+=v.durationMinutes;g.count++;groups.set(key,g);}}
    const best=kind=>[...groups.values()].filter(g=>g.kind===kind).sort((a,b)=>b.earning/b.minutes-a.earning/a.minutes)[0]||null;
    const seller=best('seller');if(seller)seller.label=sellers.find(s=>s.id===seller.label)?.name||'Seller đã xóa';
    return {visits:rows.length,measured:measured.length,visitIncome:rows.reduce((a,v)=>a+(v.earning??0),0),visitKm:rows.reduce((a,v)=>a+(v.distanceKm??0),0),visitMinutes:rows.reduce((a,v)=>a+(v.durationMinutes??0),0),shiftTotals,bestSeller:seller,bestArea:best('area'),bestSlot:best('slot')};
  }
}
