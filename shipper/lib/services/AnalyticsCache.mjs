import { vietnamTime } from './time.mjs';
import { SellerScoringService } from './SellerScoringService.mjs';
import { ActivityPredictionService } from './ActivityPredictionService.mjs';
import { HotspotService } from './HotspotService.mjs';
export class AnalyticsCache {
  key=null; result=null; computations=0;
  get(data,revision,now=Date.now()) {
    const t=vietnamTime(now),key=`${revision}|${t.date}|${Math.floor(t.hour/2)}`;
    if(this.key===key)return this.result;
    const bySeller=new Map();for(const v of data.visits){if(!bySeller.has(v.sellerId))bySeller.set(v.sellerId,[]);bySeller.get(v.sellerId).push(v);}
    const sellers=data.sellers.map(s=>({...s,score:SellerScoringService.score(bySeller.get(s.id)||[],data.visits,now),activity:ActivityPredictionService.predict(bySeller.get(s.id)||[],now)}));
    // Prediction remains current at first computation, frozen until the requested day/slot invalidation.
    this.result={sellers,hotspots:HotspotService.build(sellers,now)};this.key=key;this.computations++;return this.result;
  }
}
