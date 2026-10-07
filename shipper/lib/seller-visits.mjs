import { vietnamTime } from './services/time.mjs';
import { validateCoordinates } from './points.mjs';
const fields=['id','sellerId','timestamp','packageCount','waitingMinutes','deliveryArea','distanceKm','earning','durationMinutes','groupedOrderCount','quality','latitude','longitude','detailsRecorded','gpsAccuracy','gpsTimestamp'];
function number(value,label,min,max,integer=false,optional=false){if(optional&&(value===null||value===undefined))return null;if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))throw new Error(label+' không hợp lệ.');return value;}
export function validateVisit(value,now=Date.now(),allowStaleQuick=false) {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Lịch sử không hợp lệ.');
  if(Object.keys(value).some(k=>!fields.includes(k)))throw new Error('Chỉ lưu dữ liệu chuyến; không lưu thông tin cá nhân khách hàng.');
  for(const key of ['id','sellerId'])if(typeof value[key]!=='string'||!value[key].trim()||value[key].length>100)throw new Error('Mã lịch sử hoặc seller không hợp lệ.');
  if(typeof value.timestamp!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value.timestamp)||!Number.isFinite(Date.parse(value.timestamp))||Date.parse(value.timestamp)>now+60000)throw new Error('Thời gian ghi nhận không hợp lệ.');
  if(new Date(value.timestamp.slice(0,10)+'T00:00:00Z').toISOString().slice(0,10)!==value.timestamp.slice(0,10))throw new Error('Ngày ghi nhận không hợp lệ.');
  const timestamp=new Date(value.timestamp).toISOString(),time=vietnamTime(timestamp);
  if(value.deliveryArea!=null&&(typeof value.deliveryArea!=='string'||value.deliveryArea.length>120))throw new Error('Khu giao không hợp lệ.');
  const coords=validateCoordinates(value.latitude,value.longitude);
  const detailsRecorded=value.detailsRecorded??1;if(detailsRecorded!==0&&detailsRecorded!==1)throw new Error('Chế độ ghi nhận không hợp lệ.');
  const gpsAccuracy=number(value.gpsAccuracy,'Sai số GPS',0,10000,false,true);
  let gpsTimestamp=null;
  if(value.gpsTimestamp!=null){if(typeof value.gpsTimestamp!=='string'||!Number.isFinite(Date.parse(value.gpsTimestamp))||!/(Z|[+-]\d{2}:\d{2})$/.test(value.gpsTimestamp)||Date.parse(value.gpsTimestamp)>now+60000)throw new Error('Thời gian GPS không hợp lệ.');gpsTimestamp=new Date(value.gpsTimestamp).toISOString();}
  if((gpsAccuracy!==null||gpsTimestamp!==null)&&coords.latitude===null)throw new Error('Thiếu tọa độ GPS.');
  if(detailsRecorded===0&&(coords.latitude===null||gpsAccuracy===null||gpsAccuracy>100||gpsTimestamp===null||!allowStaleQuick&&(now-Date.parse(gpsTimestamp)>60000||now-Date.parse(timestamp)>60000)||value.packageCount!==1||(value.groupedOrderCount??1)!==1||value.waitingMinutes!=null||value.earning!=null||value.distanceKm!=null||value.durationMinutes!=null||value.deliveryArea||value.quality&&value.quality!=='normal'))throw new Error('Ghi +1 chỉ dùng GPS mới và chưa bổ sung số liệu chuyến.');
  const quality=value.quality??'normal';if(!['normal','good','bad'].includes(quality))throw new Error('Đánh dấu chuyến không hợp lệ.');
  return {id:value.id,sellerId:value.sellerId,timestamp,dayOfWeek:time.dayOfWeek,hour:time.hour,packageCount:number(value.packageCount,'Số kiện',1,1000,true),waitingMinutes:number(value.waitingMinutes,'Phút chờ',0,240,false,true),deliveryArea:(value.deliveryArea??'').trim(),distanceKm:number(value.distanceKm,'Km',0,2000,false,true),earning:number(value.earning,'Thu nhập',0,10000000,true,true),durationMinutes:number(value.durationMinutes,'Phút chuyến',0,2880,false,true),groupedOrderCount:number(value.groupedOrderCount??1,'Số đơn ghép',1,1000,true),quality,detailsRecorded,gpsAccuracy,gpsTimestamp,...coords};
}
