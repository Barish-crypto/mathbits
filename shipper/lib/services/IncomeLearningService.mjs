import {vietnamTime} from './time.mjs';
import {behaviorSlot,behaviorSlotLabel,weekdayLabel} from './SellerBehaviorService.mjs';
export function sessionMetrics(s){const minutes=(Date.parse(s.endedAt)-Date.parse(s.startedAt))/60000;if(s.status!=='completed'||!Number.isFinite(minutes)||minutes<1||minutes>1440||typeof s.income!=='number'||!Number.isFinite(s.income)||s.income<0||typeof s.fuel!=='number'||!Number.isFinite(s.fuel)||s.fuel<0)return null;return {minutes,hours:minutes/60,net:s.income-s.fuel,netPerHour:(s.income-s.fuel)/minutes*60,ordersPerHour:typeof s.orders==='number'&&s.orders>=0?s.orders/minutes*60:null,netPerKm:typeof s.km==='number'&&s.km>0?(s.income-s.fuel)/s.km:null};}
export function durationBand(hours){return hours<1?0:hours<=2?1:hours<=4?2:3;}
const durationLabel=b=>['dưới 1h','1–2h','2–4h','trên 4h'][b];
export class IncomeLearningService {
 static compare(sessions,days=30,now=Date.now()){
  const cutoff=days?vietnamTime(now-(days-1)*86400000).date:null,rows=sessions.filter(s=>Date.parse(s.endedAt)<=now&&(!cutoff||vietnamTime(s.startedAt).date>=cutoff)).map(s=>({...s,metrics:sessionMetrics(s)})).filter(s=>s.metrics);
  const groups=new Map();for(const s of rows){const g=groups.get(s.hotspotKey)||{key:s.hotspotKey,name:s.name,rows:[]};g.rows.push(s);groups.set(s.hotspotKey,g);}
  return [...groups.values()].map(g=>{
   const contexts=new Map();for(const s of g.rows){const t=vietnamTime(s.startedAt),key=t.dayOfWeek+'|'+behaviorSlot(t.hour)+'|'+durationBand(s.metrics.hours),c=contexts.get(key)||{key,day:t.dayOfWeek,slot:behaviorSlot(t.hour),band:durationBand(s.metrics.hours),own:[]};c.own.push(s);contexts.set(key,c);}
   let ownNet=0,hours=0,expectedNet=0;const matched=[],controls=[],comparisons=[];
   const ownSellers=new Set(g.rows.flatMap(s=>s.sellerIds||[]));
   for(const c of contexts.values()){const other=rows.filter(s=>s.hotspotKey!==g.key&&!(s.sellerIds||[]).some(id=>ownSellers.has(id))&&vietnamTime(s.startedAt).dayOfWeek===c.day&&behaviorSlot(vietnamTime(s.startedAt).hour)===c.slot&&durationBand(s.metrics.hours)===c.band);if(!other.length)continue;const controlHours=other.reduce((a,s)=>a+s.metrics.hours,0),baseline=other.reduce((a,s)=>a+s.metrics.net,0)/controlHours,ownHours=c.own.reduce((a,s)=>a+s.metrics.hours,0),net=c.own.reduce((a,s)=>a+s.metrics.net,0);hours+=ownHours;ownNet+=net;expectedNet+=baseline*ownHours;matched.push(...c.own);controls.push(...other);comparisons.push({label:weekdayLabel(c.day)+' '+behaviorSlotLabel(c.slot)+' · '+durationLabel(c.band),ownCount:c.own.length,otherCount:other.length,ownRate:net/ownHours,baseline});}
   const uniqueControls=[...new Map(controls.map(s=>[s.id,s])).values()],ownDays=new Set(matched.map(s=>vietnamTime(s.startedAt).date)).size,otherDays=new Set(uniqueControls.map(s=>vietnamTime(s.startedAt).date)).size;
   const ready=matched.length>=5&&uniqueControls.length>=5&&ownDays>=3&&otherDays>=3&&hours/g.rows.reduce((a,s)=>a+s.metrics.hours,0)>=.6;
   const allHours=g.rows.reduce((a,s)=>a+s.metrics.hours,0),net=g.rows.reduce((a,s)=>a+s.metrics.net,0),rate=hours?ownNet/hours:null,baseline=hours?expectedNet/hours:null,difference=rate===null?null:rate-baseline,delta=difference===null?null:Math.abs(difference)<1e-6?0:difference;
   return {key:g.key,name:g.name,count:g.rows.length,days:new Set(g.rows.map(s=>vietnamTime(s.startedAt).date)).size,net,netPerHour:net/allHours,matchedCount:matched.length,otherCount:uniqueControls.length,ownDays,otherDays,coverage:hours/allHours,rate,baseline,delta,percent:baseline>0?delta/baseline*100:null,ready,verdict:!ready?'Chưa đủ mẫu so sánh':delta>0?'Quan sát: hiệu quả hơn':delta<0?'Quan sát: hiệu quả thấp hơn':'Quan sát: tương đương',comparisons};
  }).sort((a,b)=>Number(b.ready)-Number(a.ready)||(b.delta??-Infinity)-(a.delta??-Infinity)||b.count-a.count||a.key.localeCompare(b.key));
 }
}
