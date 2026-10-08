import {sessionMetrics} from './IncomeLearningService.mjs';
export const MIN_SHARED_SELLERS=3,MIN_SHARED_CONTRIBUTORS=3;
// Fixed ~500m cells, independent of any one shop; expose only the cell centre.
export function areaCell(latitude,longitude){const y=Math.floor(latitude/.0045),x=Math.floor(longitude/.0047);return {id:`cell_${y}_${x}`,latitude:Number(((y+.5)*.0045).toFixed(4)),longitude:Number(((x+.5)*.0047).toFixed(4))};}
const physicalShops=rows=>new Set(rows.map(s=>`${Math.floor(s.latitude/.00045)}:${Math.floor(s.longitude/.00047)}`)).size;
const median=values=>{const a=[...values].sort((a,b)=>a-b),n=a.length;return n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2;};
export class CommunityIntelligenceService {
 static aggregate(signals,measurements=[],minSellers=MIN_SHARED_SELLERS){
  const cells=new Map();for(const s of signals){if(!s.consent||!Number.isFinite(s.latitude)||!Number.isFinite(s.longitude))continue;const cell=areaCell(s.latitude,s.longitude),rows=cells.get(cell.id)||{cell,signals:[]};rows.signals.push(s);cells.set(cell.id,rows);}
  return [...cells.values()].filter(c=>physicalShops(c.signals)>=minSellers&&new Set(c.signals.map(s=>s.ownerId)).size>=MIN_SHARED_CONTRIBUTORS).map(c=>{
   const byOwner=new Map();for(const s of c.signals){const list=byOwner.get(s.ownerId)||[];list.push(s);byOwner.set(s.ownerId,list);}
   // Equal weight per contributor; one driver cannot overwhelm all others by importing many shops.
   const avg=field=>[...byOwner.values()].reduce((sum,list)=>sum+list.reduce((a,s)=>a+s[field],0)/list.length,0)/byOwner.size;
   const score=Math.round(avg('score')),score30=Math.round(avg('score30')),score60=Math.round(avg('score60'));
   const rows=measurements.filter(s=>s.consent&&s.areaCell===c.cell.id).map(s=>({...s,metrics:sessionMetrics(s)})).filter(s=>s.metrics&&s.metrics.minutes>=15&&s.metrics.minutes<=720);
   let effectiveness=null;if(rows.length>=5&&new Set(rows.map(s=>s.ownerId)).size>=3){const rates=rows.map(s=>s.metrics.netPerHour),mid=median(rates),deviations=rates.map(n=>Math.abs(n-mid)),mad=median(deviations);const trimmed=rows.filter(s=>Math.abs(s.metrics.netPerHour-mid)<=Math.max(1,mad*3));if(trimmed.length>=5&&new Set(trimmed.map(s=>s.ownerId)).size>=3){effectiveness=median(trimmed.map(s=>s.metrics.netPerHour))>0?'Đã có hiệu suất sau xăng dương':'Hiệu suất sau xăng còn thấp';}}
   return {hotspotId:c.cell.id,area:'Khu vực '+c.cell.id,centerApprox:{latitude:c.cell.latitude,longitude:c.cell.longitude},score,score30,score60,confidence:Math.round(avg('confidence')*10)/10,sellerSignal:c.signals.length>=10?'10+':c.signals.length>=5?'5+':'Đủ tín hiệu khu vực',trend30:score30-score,trend60:score60-score,effectiveness};
  }).sort((a,b)=>b.score-a.score||a.hotspotId.localeCompare(b.hotspotId));
 }
}
