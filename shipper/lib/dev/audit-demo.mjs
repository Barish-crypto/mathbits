import {vietnamTime,DAY} from '../services/time.mjs';
import {SellerScoringService} from '../services/SellerScoringService.mjs';
// Deterministic, memory-only fixtures. No API calls and no production database writes.
export function auditDemo(now){
 const centers=[[16.071,108.151],[16.083,108.201],[16.045,108.241]],sellers=Array.from({length:10},(_,i)=>{const cluster=i<5?0:i<8?1:2;return {id:'demo-'+i,name:'DEMO Seller '+String.fromCharCode(65+i),address:'GPS giả lập · cụm '+(cluster+1),latitude:centers[cluster][0]+(i%5)*.0005,longitude:centers[cluster][1],service:'SPX'};});
 const midnight=Date.parse(vietnamTime(now).date+'T00:00:00+07:00'),visits=[];
 for(let day=1;day<=60;day++)for(let i=0;i<10;i++){const date=midnight-day*DAY,weekday=vietnamTime(date).dayOfWeek;if(i===2?weekday!==6:i===3?day%3!==0:weekday===0||weekday===6)continue;if(i===4&&day<25)continue;const hour=i===1?14:i===2?8:i===3?6+day%13:10;const timestamp=new Date(date+hour*3600000+(day%3)*10*60000).toISOString();visits.push({id:'demo-v-'+i+'-'+day,sellerId:sellers[i].id,timestamp,dayOfWeek:weekday,hour,latitude:sellers[i].latitude,longitude:sellers[i].longitude,packageCount:3+i%3,waitingMinutes:2+i%4,earning:30000+i*1000,distanceKm:3+i%3,durationMinutes:20+i,groupedOrderCount:i%2?1:2,detailsRecorded:1});}
 return {sellers:sellers.map(s=>({...s,lastSeen:visits.find(v=>v.sellerId===s.id)?.timestamp,score:SellerScoringService.score(visits.filter(v=>v.sellerId===s.id),visits,now)})),visits};
}
