import {ActivityPredictionService} from './ActivityPredictionService.mjs';
import {HotspotService} from './HotspotService.mjs';
import {validHistory} from './time.mjs';
export function trendFor(current,future) {
  const delta=Math.round(future)-Math.round(current);
  const level=delta>=10?'strong-rise':delta>=4?'rise':delta<=-10?'strong-fall':delta<=-4?'fall':'stable';
  const label=delta>=10?'↑ Mạnh lên rõ':delta>=4?'↑ Đang mạnh lên':delta<=-10?'↓ Yếu đi rõ':delta<=-4?'↓ Đang yếu đi':'→ Ổn định';
  return {delta,level,label};
}
export class RadarService {
  static prepare(scoredSellers,visits,observedAt) {
    const bySeller=new Map();
    for(const v of validHistory(visits,observedAt)){if(!bySeller.has(v.sellerId))bySeller.set(v.sellerId,[]);bySeller.get(v.sellerId).push(v);}
    return {scoredSellers,bySeller};
  }
  /** @param {any} prepared @param {number} atTime @param {any} [driver] */
  static calculateHotspots(prepared,atTime,driver=null) {
    const sellers=prepared.scoredSellers.map(s=>({...s,activity:ActivityPredictionService.predict(prepared.bySeller.get(s.id)||[],atTime)}));
    // Keep the scoring formula intact; only supported candidates become public recommendations.
    return HotspotService.build(sellers,atTime,driver).filter(h=>h.eligible);
  }
  /** @param {any[]} sellers @param {any[]} visits @param {number} now @param {any} [driver] */
  static project(sellers,visits,now=Date.now(),driver=null) {
    const prepared=this.prepare(sellers,visits,now);
    const current=this.calculateHotspots(prepared,now,driver),in30=this.calculateHotspots(prepared,now+30*60000,driver),in60=this.calculateHotspots(prepared,now+60*60000,driver);
    const maps=[current,in30,in60].map(list=>new Map(list.map(h=>[h.id,h]))),ids=new Set([...current,...in30,...in60].map(h=>h.id));
    const rows=[...ids].map(id=>{
      const [a,b,c]=maps.map(m=>m.get(id)),anchor=a||b||c;
      const currentScore=a?.score??0,score30=b?.score??0,score60=c?.score??0;
      const starting=(b?.members||[]).filter(s=>s.activity.probability>=.4&&(a?.members.find(p=>p.id===s.id)?.activity.probability??0)<.4);
      const confidence=anchor.confidence;
      return {confidence,trendReliable:confidence>=.6,id,name:anchor.name,currentScore,score30,score60,trend30:trendFor(currentScore,score30),trend60:trendFor(currentScore,score60),startingCount:starting.length,window30:b?.window??null,current:a,future30:b,future60:c};
    }).sort((a,b)=>b.score30-a.score30||a.id.localeCompare(b.id));
    return {asOf:now,current,in30,in60,rows};
  }
}
export class RadarCache {
  key=null;
  /** @type {ReturnType<typeof RadarService.project> | null} */
  result=null;
  computations=0;
  /** @param {any[]} sellers @param {any[]} visits @param {number} revision @param {number} now @param {any} [driver] */
  get(sellers,visits,revision,now=Date.now(),driver=null){
    const key=`${revision}|${Math.floor(now/300000)}|${driver?.latitude??''}|${driver?.longitude??''}`;
    if(this.key===key&&this.result!==null)return this.result;
    this.result=RadarService.project(sellers,visits,now,driver);this.key=key;this.computations++;return this.result;
  }
}
