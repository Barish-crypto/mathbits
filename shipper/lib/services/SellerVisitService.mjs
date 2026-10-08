import {hasCoordinates,distanceKm} from './HotspotService.mjs';
import {validateVisit} from '../seller-visits.mjs';
function payload(value,now){const result=validateVisit(value,now);delete result.dayOfWeek;delete result.hour;return result;}
export const QUICK_RADIUS_KM=.25;
export const WAIT_PRESETS=[{label:'0–3',minutes:3},{label:'4–5',minutes:5},{label:'6–10',minutes:10},{label:'>10',minutes:15}];
export function freshPosition(position,now=Date.now()) {
  const stamp=position?.capturedAt;
  return hasCoordinates(position||{})&&typeof stamp==='number'&&Number.isFinite(stamp)&&now-stamp>=-60000&&now-stamp<=60000&&typeof position.accuracy==='number'&&position.accuracy>=0&&position.accuracy<=100;
}
export function nearbySellers(sellers,position,now=Date.now()) {
  const usable=hasCoordinates(position||{});
  return sellers.map(s=>({...s,distanceKm:usable&&hasCoordinates(s)?distanceKm(position,s):null,quickEligible:freshPosition(position,now)&&hasCoordinates(s)&&distanceKm(position,s)<=QUICK_RADIUS_KM}))
    .sort((a,b)=>(a.distanceKm??Infinity)-(b.distanceKm??Infinity)||a.name.localeCompare(b.name,'vi'));
}
export function quickVisit(seller,position,now=Date.now(),id=crypto.randomUUID()) {
  if(!freshPosition(position,now)||!hasCoordinates(seller)||distanceKm(position,seller)>QUICK_RADIUS_KM)throw new Error('Ghi +1 cần GPS mới, sai số không quá 100 m và cách shop không quá 250 m. Bạn vẫn có thể mở biểu mẫu ghi nhận.');
  return payload({id,sellerId:seller.id,timestamp:new Date(now).toISOString(),packageCount:1,groupedOrderCount:1,detailsRecorded:0,latitude:position.latitude,longitude:position.longitude,gpsAccuracy:position.accuracy,gpsTimestamp:new Date(position.capturedAt).toISOString()},now);
}
export function homeState(sellers,visits,hotspots) {
  const missingGps=sellers.filter(s=>!hasCoordinates(s)).length;
  const supported=hotspots.some(h=>h.eligible);
  return {kind:!sellers.length?'new':supported?'ready':missingGps>0?'gps':!visits.length?'history':'learning',sellerCount:sellers.length,missingGps,visitCount:visits.length};
}
export class SellerVisitService {
  static quick=quickVisit;
  static nearby=nearbySellers;
  static homeState=homeState;
  /** @param {string} sellerId @param {any} form @param {any} [position] @param {any} [previous] @param {number} [now] @param {string} [id] */
  static detailed(sellerId,form,position=null,previous=null,now=Date.now(),id=crypto.randomUUID()){
    if(position&&(!hasCoordinates(position)||!Number.isFinite(position.capturedAt)||now-position.capturedAt>60000||position.capturedAt-now>60000))position=null;
    const optional=v=>v===''||v===null||v===undefined?null:Number(v);
    const stamp=previous?.timestamp??new Date(now).toISOString();
    return payload({id:previous?.id??id,sellerId,timestamp:stamp,packageCount:Number(form.packageCount),waitingMinutes:optional(form.waitingMinutes),groupedOrderCount:form.grouped?Number(form.groupedOrderCount??2):1,deliveryArea:form.deliveryArea??'',earning:optional(form.earning),distanceKm:optional(form.distanceKm),durationMinutes:optional(form.durationMinutes),quality:form.quality??'normal',detailsRecorded:1,latitude:previous?.latitude??position?.latitude??null,longitude:previous?.longitude??position?.longitude??null,gpsAccuracy:previous?.gpsAccuracy??position?.accuracy??null,gpsTimestamp:previous?.gpsTimestamp??(position?.capturedAt?new Date(position.capturedAt).toISOString():null)},now);
  }
}
