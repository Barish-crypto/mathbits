import {validHistory,vietnamTime,decay,clock} from './time.mjs';
import {ActivityPredictionService} from './ActivityPredictionService.mjs';
export const weekdayLabel=day=>['CN','T2','T3','T4','T5','T6','T7'][day];
export function behaviorSlot(hour){return Math.floor(hour/2);}
export function behaviorSlotLabel(index){return `${clock(index*120)}–${clock((index+1)*120)}`;}
export class SellerBehaviorService {
 static profile(visits,now=Date.now()){
  const rows=validHistory(visits,now,60),cells=new Map();
  for(const v of rows){const t=vietnamTime(v.timestamp),index=behaviorSlot(t.hour),key=t.dayOfWeek+'|'+index,c=cells.get(key)||{dayOfWeek:t.dayOfWeek,slot:index,dates:new Map()};c.dates.set(t.date,Math.max(c.dates.get(t.date)||0,decay(v.timestamp,now)));cells.set(key,c);}
  const patterns=[...cells.values()].map(c=>({dayOfWeek:c.dayOfWeek,slot:c.slot,weekday:weekdayLabel(c.dayOfWeek),window:behaviorSlotLabel(c.slot),days:c.dates.size,weight:[...c.dates.values()].reduce((a,b)=>a+b,0)})).sort((a,b)=>b.weight-a.weight||a.dayOfWeek-b.dayOfWeek||a.slot-b.slot);
  const dates=new Set(rows.map(v=>vietnamTime(v.timestamp).date)),support=dates.size>=10?'Nhiều lịch sử':dates.size>=5?'Đang học ổn định':'Ít lịch sử';
  const forecast=[];
  // Evaluate future calendars against observed history only; no future visits leak into the model.
  const today=vietnamTime(now);const midnight=Date.parse(today.date+'T00:00:00+07:00');
  for(let d=0;d<7;d++){const day=midnight+d*86400000,t=vietnamTime(day),same=patterns.filter(p=>p.dayOfWeek===t.dayOfWeek);if(!same.length)continue;const candidates=same.filter(p=>day+(p.slot+1)*7200000>now).map(p=>{const at=Math.max(now,day+p.slot*7200000+3600000),a=ActivityPredictionService.predict(rows,at),supportDays=new Set(validHistory(rows,at,60).filter(v=>{const t=vietnamTime(v.timestamp);return t.dayOfWeek===p.dayOfWeek&&behaviorSlot(t.hour)===p.slot;}).map(v=>vietnamTime(v.timestamp).date)).size;return {date:t.date,weekday:weekdayLabel(t.dayOfWeek),window:p.window,at,probability:a.probability,matchingDays:supportDays,insufficient:supportDays<3||a.insufficient};}).sort((a,b)=>b.probability-a.probability);if(candidates[0])forecast.push(candidates[0]);}
  return {days:dates.size,visits:rows.length,support,patterns,forecast};
 }
}
