import { DAY, validHistory, vietnamTime, decay, clock } from './time.mjs';
export function activityLabel(value) { return value >= .8 ? 'Rất cao' : value >= .6 ? 'Cao' : value >= .4 ? 'Trung bình' : value >= .2 ? 'Thấp' : 'Rất thấp'; }
export function strongWindow(visits, now) {
  const rows=validHistory(visits,now,60);if(!rows.length)return null;
  const bins=Array(48).fill(0);
  for(const v of rows){const t=vietnamTime(v.timestamp);bins[Math.floor((t.hour*60+t.minute)/30)]+=decay(v.timestamp,now);}
  // Strongest adjacent hour; return the observed span, expanded 15 minutes either side.
  let start=0;for(let i=1;i<48;i++)if(bins[i]+bins[(i+1)%48]>bins[start]+bins[(start+1)%48])start=i;
  const selected=rows.filter(v=>{const t=vietnamTime(v.timestamp),b=Math.floor((t.hour*60+t.minute)/30);return b===start||b===(start+1)%48;});
  const minutes=selected.map(v=>{const t=vietnamTime(v.timestamp);let m=t.hour*60+t.minute;if(start===47&&m<60)m+=1440;return m;});
  const from=Math.min(...minutes)-15,to=Math.max(...minutes)+15;
  return {from,to,label:`${clock(from)}–${clock(to)}`};
}
export class ActivityPredictionService {
  static predict(visits, now=Date.now()) {
    const rows=validHistory(visits,now,60), t=vietnamTime(now), insufficient=validHistory(visits,now).length<3;
    if(!rows.length)return {probability:0,label:'Chưa đủ dữ liệu',insufficient:true,window:null,matchingDays:0};
    // Max one observation per local date: repeated orders do not fabricate independent evidence.
    const observed=new Map();
    for(const v of rows){const vt=vietnamTime(v.timestamp);if(vt.dayOfWeek!==t.dayOfWeek)continue;const minutes=vt.hour*60+vt.minute, current=t.hour*60+t.minute;const delta=Math.min(Math.abs(minutes-current),1440-Math.abs(minutes-current));const match=Math.exp(-.5*(delta/60)**2);observed.set(vt.date,Math.max(observed.get(vt.date)||0,match));}
    const first=Math.max(new Date(now).getTime()-59*DAY,Math.min(...rows.map(v=>Date.parse(v.timestamp))));
    const firstDate=vietnamTime(first).date,today=t.date;let opportunities=0,hits=0;
    // Weekday opportunities, including dates with no recorded visit. Absence of a record is not proof a shop was closed.
    for(let offset=0;offset<60;offset++){const date=new Date(new Date(now).getTime()-offset*DAY),dt=vietnamTime(date);if(dt.date<firstDate||dt.date>today||dt.dayOfWeek!==t.dayOfWeek)continue;const w=Math.exp(-offset/30);opportunities+=w;hits+=(observed.get(dt.date)||0)*w;}
    const estimate=(hits+.25)/(opportunities+1);
    const reliability=Math.min(1,new Set(rows.map(v=>vietnamTime(v.timestamp).date)).size/7);
    const probability=Math.min(insufficient?.39:1,Math.max(0,estimate*reliability));
    const matching=rows.filter(v=>vietnamTime(v.timestamp).dayOfWeek===t.dayOfWeek);
    return {probability,label:rows.length<4?'Chưa đủ dữ liệu':activityLabel(probability),insufficient,window:strongWindow(matching,now),matchingDays:observed.size,weekdayContribution:hits,opportunities,timeContribution:opportunities?hits/opportunities:0,reliability};
  }
}
