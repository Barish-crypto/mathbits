import {vietnamTime} from './services/time.mjs';
import {behaviorSlot} from './services/SellerBehaviorService.mjs';
export function validateSessionStart(v,now=Date.now(),allowReplay=false){
 if(!v||typeof v!=='object'||Object.keys(v).some(k=>!['id','name','sellerIds','startedAt','recommendationId'].includes(k)))throw new Error('Chỉ lưu thông tin điểm đứng; không lưu dữ liệu khách.');
 if(typeof v.id!=='string'||!v.id.trim()||v.id.length>100||typeof v.name!=='string'||!v.name.trim()||v.name.length>200||!Array.isArray(v.sellerIds)||!v.sellerIds.length||v.sellerIds.length>500||v.sellerIds.some(id=>typeof id!=='string'||!id||id.length>100))throw new Error('Điểm thử không hợp lệ.');
 const stamp=Date.parse(v.startedAt);if(typeof v.startedAt!=='string'||!/(Z|[+-]\d{2}:\d{2})$/.test(v.startedAt)||!Number.isFinite(stamp)||stamp>now+60000||!allowReplay&&stamp<now-60000)throw new Error('Hãy bắt đầu đo ngay khi quyết định thử điểm.');
 if(v.recommendationId!=null&&(typeof v.recommendationId!=='string'||!v.recommendationId||v.recommendationId.length>100))throw new Error('Mã đề xuất không hợp lệ.');
 const sellerIds=[...new Set(v.sellerIds)].sort(),startedAt=new Date(stamp).toISOString(),t=vietnamTime(startedAt);return {recommendationId:v.recommendationId??null,id:v.id,name:v.name.trim(),sellerIds,hotspotKey:sellerIds.join('|'),startedAt,dayOfWeek:t.dayOfWeek,slot:behaviorSlot(t.hour)};
}
export function validateSessionEnd(v,session,now=Date.now()){
 if(!v||typeof v!=='object'||Object.keys(v).some(k=>!['endedAt','income','fuel','km','orders'].includes(k)))throw new Error('Số liệu kết thúc không hợp lệ.');
 const stamp=Date.parse(v.endedAt),minutes=(stamp-Date.parse(session.startedAt))/60000;if(typeof v.endedAt!=='string'||!/(Z|[+-]\d{2}:\d{2})$/.test(v.endedAt)||!Number.isFinite(stamp)||stamp>now+60000||minutes<1||minutes>1440)throw new Error('Lần thử cần từ 1 phút đến 24 giờ.');
 const number=(n,label,max,optional=false,integer=true)=>{if(optional&&(n===null||n===undefined))return null;if(typeof n!=='number'||!Number.isFinite(n)||n<0||n>max||integer&&!Number.isInteger(n))throw new Error(label+' không hợp lệ.');return n;};
 return {endedAt:new Date(stamp).toISOString(),income:number(v.income,'Thu nhập',10000000),fuel:number(v.fuel,'Xăng',1000000),km:number(v.km,'Km',2000,true,false),orders:number(v.orders,'Số đơn',1000,true),minutes};
}
