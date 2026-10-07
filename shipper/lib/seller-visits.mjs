import { vietnamTime } from './services/time.mjs';
import { validateCoordinates } from './points.mjs';
const fields=['id','sellerId','timestamp','packageCount','waitingMinutes','deliveryArea','distanceKm','earning','durationMinutes','groupedOrderCount','quality','latitude','longitude'];
function number(value,label,min,max,integer=false,optional=false){if(optional&&(value===null||value===undefined))return null;if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||(integer&&!Number.isInteger(value)))throw new Error(label+' không hợp lệ.');return value;}
export function validateVisit(value,now=Date.now()) {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Lịch sử không hợp lệ.');
  if(Object.keys(value).some(k=>!fields.includes(k)))throw new Error('Chỉ lưu dữ liệu chuyến; không lưu thông tin cá nhân khách hàng.');
  for(const key of ['id','sellerId'])if(typeof value[key]!=='string'||!value[key].trim()||value[key].length>100)throw new Error('Mã lịch sử hoặc seller không hợp lệ.');
  if(typeof value.timestamp!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value.timestamp)||!Number.isFinite(Date.parse(value.timestamp))||Date.parse(value.timestamp)>now+60000)throw new Error('Thời gian ghi nhận không hợp lệ.');
  if(new Date(value.timestamp.slice(0,10)+'T00:00:00Z').toISOString().slice(0,10)!==value.timestamp.slice(0,10))throw new Error('Ngày ghi nhận không hợp lệ.');
  const timestamp=new Date(value.timestamp).toISOString(),time=vietnamTime(timestamp);
  if(value.deliveryArea!=null&&(typeof value.deliveryArea!=='string'||value.deliveryArea.length>120))throw new Error('Khu giao không hợp lệ.');
  const coords=validateCoordinates(value.latitude,value.longitude);
  const quality=value.quality??'normal';if(!['normal','good','bad'].includes(quality))throw new Error('Đánh dấu chuyến không hợp lệ.');
  return {id:value.id,sellerId:value.sellerId,timestamp,dayOfWeek:time.dayOfWeek,hour:time.hour,packageCount:number(value.packageCount,'Số kiện',1,1000,true),waitingMinutes:number(value.waitingMinutes,'Phút chờ',0,240,false,true),deliveryArea:(value.deliveryArea??'').trim(),distanceKm:number(value.distanceKm,'Km',0,2000,false,true),earning:number(value.earning,'Thu nhập',0,10000000,true,true),durationMinutes:number(value.durationMinutes,'Phút chuyến',0,2880,false,true),groupedOrderCount:number(value.groupedOrderCount??1,'Số đơn ghép',1,1000,true),quality,...coords};
}
