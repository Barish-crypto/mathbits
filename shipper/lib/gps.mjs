import {validateCoordinates} from './points.mjs';
export function gpsErrorMessage(error){
 if(error?.code===1)return 'Bạn chưa cho phép vị trí. Hãy bật quyền vị trí cho website trong trình duyệt rồi thử lại.';
 if(error?.code===2)return 'Chưa xác định được vị trí. Hãy bật định vị trên điện thoại và thử ở nơi thoáng hơn.';
 if(error?.code===3)return 'Lấy vị trí quá lâu. Vui lòng thử lại.';
 return 'Không lấy được GPS. Bạn vẫn có thể lưu điểm bằng địa chỉ.';
}
export function getCurrentCoordinates(geolocation,secure=true){
 return new Promise((resolve,reject)=>{
  if(!secure){reject(new Error('GPS cần kết nối HTTPS an toàn.'));return;}
  if(!geolocation?.getCurrentPosition){reject(new Error('Trình duyệt chưa hỗ trợ vị trí. Hãy thử Chrome hoặc Safari trên điện thoại.'));return;}
  geolocation.getCurrentPosition(position=>{
   try{const coordinates=validateCoordinates(position.coords.latitude,position.coords.longitude);if(coordinates.latitude===null)throw new Error('Tọa độ GPS không hợp lệ.');resolve({...coordinates,accuracy:Number.isFinite(position.coords.accuracy)&&position.coords.accuracy>=0?position.coords.accuracy:null});}catch(e){reject(e);}
  },error=>reject(new Error(gpsErrorMessage(error))),{enableHighAccuracy:true,timeout:15000,maximumAge:0});
 });
}
