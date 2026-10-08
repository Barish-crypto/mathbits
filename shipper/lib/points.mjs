export const SERVICES = ['ShopeeFood','SPX','Shopee','Delivery','Khác'];
export function normalize(value){return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();}
export function validatePoint(value){
 if(!value || typeof value!=='object' || Array.isArray(value))throw new Error('Thông tin điểm không hợp lệ.');
 const point={name:'',address:'',phone:'',notes:''};for(const [key,max] of [['name',120],['address',500],['phone',25],['notes',2000]]){if(value[key]!==undefined && typeof value[key]!=='string')throw new Error('Thông tin phải là văn bản.');point[key]=(value[key]||'').trim();if(point[key].length>max)throw new Error('Thông tin quá dài.');}
 if(!point.name || !point.address)throw new Error('Vui lòng nhập tên điểm và địa chỉ.');
 if(point.phone && !/^\+?[0-9\s().-]{7,25}$/.test(point.phone))throw new Error('Số điện thoại không hợp lệ.');
 if(!SERVICES.includes(value.service))throw new Error('Dịch vụ không hợp lệ.');
 return {...point,service:value.service,...validateCoordinates(value.latitude,value.longitude)};
}
export function filterPoints(points,query,service){const term=normalize(query.trim());return points.filter(p=>(service==='Tất cả'||p.service===service)&&normalize([p.name,p.address,p.phone,p.notes].join(' ')).includes(term));}
export function validateCoordinates(latitude,longitude){
 if(latitude==null && longitude==null)return {latitude:null,longitude:null};
 if(typeof latitude!=='number'||typeof longitude!=='number'||!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude < -90||latitude > 90||longitude < -180||longitude > 180)throw new Error('Tọa độ GPS không hợp lệ.');
 return {latitude,longitude};
}
/** @param {string} address @param {number|null} [latitude] @param {number|null} [longitude] */
export function mapUrl(address,latitude=null,longitude=null){const coordinates=validateCoordinates(latitude,longitude);const destination=coordinates.latitude===null?address:`${coordinates.latitude},${coordinates.longitude}`;return 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(destination);}
export function phoneUrl(phone){return 'tel:'+phone.replace(/[^+0-9]/g,'');}
export function parseBackup(value){if(!value||value.version!==1||!Array.isArray(value.points)||value.points.length>500)throw new Error('Tệp sao lưu không hợp lệ (tối đa 500 điểm).');return value.points.map(validatePoint);}

// Directory disclosure requires an explicit nonblank search, including tool callers.
export function searchDirectory(points,query,service){return query.trim()?filterPoints(points,query,service):[];}
