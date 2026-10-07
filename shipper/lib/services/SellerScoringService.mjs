import { validHistory, vietnamTime, slot, decay, weightedMean } from './time.mjs';
export function frequencyScore(days) { return days >= 15 ? 100 : days >= 12 ? 85 : days >= 9 ? 70 : days >= 6 ? 55 : days >= 3 ? 35 : days >= 1 ? 15 : 0; }
export function confidenceScore(count) { return count > 10 ? 1 : count >= 7 ? .8 : count >= 4 ? .6 : count >= 2 ? .4 : count === 1 ? .2 : 0; }
export function consistencyScore(visits, now) {
  if (!visits.length) return 50;
  const slots = Array(7).fill(0); let total = 0;
  for (const v of visits) { const w = decay(v.timestamp, now), s = slot(vietnamTime(v.timestamp).hour); total += w; if (s >= 0) slots[s] += w; }
  const ratio = slots.sort((a,b) => b-a).slice(0,2).reduce((a,b)=>a+b,0) / total;
  return ratio >= .7 - 1e-12 ? 100 : ratio >= .6 - 1e-12 ? 85 : ratio >= .5 - 1e-12 ? 70 : ratio >= .4 - 1e-12 ? 50 : 30;
}
export function packageScore(mean) { return mean === null ? 50 : mean >= 5 ? 100 : mean >= 4 ? 85 : mean >= 3 ? 70 : mean >= 2 ? 50 : mean >= 1 ? 30 : 0; }
export function waitScore(mean) { return mean === null ? 50 : mean <= 3 ? 100 : mean <= 5 ? 85 : mean <= 8 ? 65 : mean <= 12 ? 40 : 20; }
export function groupingScore(rate) { return rate === null ? 50 : rate >= .6 - 1e-12 ? 100 : rate >= .4 - 1e-12 ? 80 : rate >= .2 - 1e-12 ? 60 : rate >= .1 - 1e-12 ? 40 : 20; }
export function tripEfficiency(v) { return typeof v.earning === 'number' && v.earning >= 0 && v.durationMinutes > 0 && v.distanceKm > 0 ? { hour:v.earning / v.durationMinutes * 60, km:v.earning / v.distanceKm } : null; }
function percentile(value, reference, field, now) {
  let below=0, equal=0, total=0;
  for (const v of reference) {
    const metric=tripEfficiency(v)[field], w=decay(v.timestamp,now);
    const tolerance=1e-9*Math.max(1,Math.abs(metric),Math.abs(value));
    total+=w;if(Math.abs(metric-value)<=tolerance)equal+=w;else if(metric<value)below+=w;
  }
  return total ? (below + equal * .5) / total : .5;
}
export function profitScore(visits, personalHistory, now) {
  const own=visits.filter(tripEfficiency), reference=validHistory(personalHistory,now).filter(tripEfficiency);
  // Few examples cannot establish a personal efficiency distribution.
  if(!own.length || reference.length<5)return 50;
  let weight=0, hour=0, km=0;
  for(const v of own){const w=decay(v.timestamp,now), m=tripEfficiency(v);weight+=w;hour+=m.hour*w;km+=m.km*w;}
  const rank=(percentile(hour/weight,reference,'hour',now)+percentile(km/weight,reference,'km',now))/2;
  return rank >= .9 ? 100 : rank >= .75 ? 85 : rank >= .25 ? 60 : rank >= .1 ? 35 : 15;
}
export class SellerScoringService {
  static score(visits, personalHistory=visits, now=Date.now()) {
    const rows=validHistory(visits,now), recent=validHistory(rows,now,30);
    const activeDays=new Set(recent.map(v=>vietnamTime(v.timestamp).date)).size;
    const details=rows.filter(v=>v.detailsRecorded!==0);
    const packages=weightedMean(details,'packageCount',now), waiting=weightedMean(rows,'waitingMinutes',now);
    let total=0, grouped=0;for(const v of details){const w=decay(v.timestamp,now);total+=w;if(v.groupedOrderCount>=2)grouped+=w;}
    const groupRate=total?grouped/total:null;
    const components={frequency:frequencyScore(activeDays),consistency:consistencyScore(rows,now),packages:packageScore(packages),wait:waitScore(waiting),profit:profitScore(rows,personalHistory,now),grouping:groupingScore(groupRate)};
    const raw=components.frequency*.25+components.consistency*.20+components.packages*.15+components.wait*.15+components.profit*.15+components.grouping*.10;
    const confidence=confidenceScore(rows.length);
    return {raw,adjusted:raw*(.5+confidence*.5),confidence,components,activeDays,count:rows.length,averagePackages:packages,averageWait:waiting,groupRate,insufficient:rows.length<3};
  }
}
