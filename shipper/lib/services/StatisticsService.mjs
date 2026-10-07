import { validHistory, vietnamTime, slot, slotLabel } from './time.mjs';
import { summarize } from '../shifts.mjs';
export function formatDuration(minutes) { const rounded=Math.max(0,Math.round(minutes));return `${Math.floor(rounded/60)}h${String(rounded%60).padStart(2,'0')}`; }
export class StatisticsService {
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
