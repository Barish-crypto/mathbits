import { vietnamTime } from './time.mjs';
import { SellerScoringService } from './SellerScoringService.mjs';
import { ActivityPredictionService } from './ActivityPredictionService.mjs';
import { HotspotService } from './HotspotService.mjs';
export class AnalyticsCache {
  key=null; /** @type {any} */ result=null; computations=0; scoreKey=null; scoreComputations=0;
  /** @type {any[]} */
  scored=[];
  get(data,revision,now=Date.now()) {
    const t=vietnamTime(now),scoreKey=`${revision}|${t.date}|${Math.floor(t.hour/2)}`,key=`${scoreKey}|${Math.floor(now/300000)}`;
    if(this.key===key)return this.result;
    const bySeller=new Map();for(const v of data.visits){if(!bySeller.has(v.sellerId))bySeller.set(v.sellerId,[]);bySeller.get(v.sellerId).push(v);}
    if(this.scoreKey!==scoreKey){this.scored=data.sellers.map(s=>({...s,score:SellerScoringService.score(bySeller.get(s.id)||[],data.visits,now)}));this.scoreKey=scoreKey;this.scoreComputations++;}
    const sellers=this.scored.map(s=>({...s,activity:ActivityPredictionService.predict(bySeller.get(s.id)||[],now)}));
    // Refresh minute-level activity every five minutes without recomputing all financial scores.
    this.result={sellers,hotspots:HotspotService.build(sellers,now)};this.key=key;this.computations++;return this.result;
  }
}
