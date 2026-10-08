import {IncomeLearningService,sessionMetrics} from './IncomeLearningService.mjs';
// Store inputs once; outcome is a deterministic projection, also returned in the API/export.
export class PointEffectivenessService extends IncomeLearningService {
 static outcome(session){const metrics=sessionMetrics(session);return metrics?{...metrics,durationMinutes:metrics.minutes,revenue:session.income,fuel:session.fuel,orders:session.orders??null,km:session.km??null}:null;}
 static visits(session,visits){const start=Date.parse(session.startedAt),end=session.endedAt?Date.parse(session.endedAt):Date.now();return visits.filter(v=>session.sellerIds.includes(v.sellerId)&&Date.parse(v.timestamp)>=start&&Date.parse(v.timestamp)<=end).map(v=>v.id);}
 static recommendationOutcomes(recommendations,sessions){return recommendations.map(r=>({...r,measurements:sessions.filter(s=>s.recommendationId===r.id).map(s=>({sessionId:s.id,result:this.outcome(s)}))}));}
}
