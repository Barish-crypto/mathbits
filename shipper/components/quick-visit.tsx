"use client";
import {privateFetch as fetch} from "@/lib/offline-client";
import {useEffect,useMemo,useRef,useState} from 'react';
import {Plus,LocateFixed,Search} from 'lucide-react';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {useSellers} from './seller-provider';
import {SellerVisitService,WAIT_PRESETS,freshPosition} from '@/lib/services/SellerVisitService.mjs';
import {normalize} from '@/lib/points.mjs';
import {AREAS} from '@/lib/shifts.mjs';
const blank={packageCount:1,waitingMinutes:'',grouped:false,groupedOrderCount:2,deliveryArea:'',earning:'',distanceKm:'',durationMinutes:'',quality:'normal'};
export default function QuickVisit({onAddSeller}:{onAddSeller:()=>void}){
 const {data,now,driver,locate,gpsBusy,gpsMessage,quickOpen,setQuickOpen,load,loading,error}=useSellers();
 const [query,setQuery]=useState(''),[sellerId,setSellerId]=useState<string|null>(null),[previous,setPrevious]=useState<any>(null),[form,setForm]=useState(blank),[busy,setBusy]=useState(false),[formError,setFormError]=useState(''),[notice,setNotice]=useState(''),[saved,setSaved]=useState<any>(null);
 const lock=useRef(false),pending=useRef<any>(null),draftId=useRef(''),life=useRef(0);
 // This subscription captures initial editor callbacks; later values are read from the current life ref.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{const handler=(e:Event)=>{const v=(e as CustomEvent).detail;if(v?.id&&v?.sellerId)edit(v.sellerId,v);};window.addEventListener('seller-visit-edit',handler);return()=>window.removeEventListener('seller-visit-edit',handler);},[]);
 // This subscription captures initial editor callbacks; later values are read from the current life ref.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{if(!quickOpen)return;setQuery('');const token=++life.current;void(async()=>{try{if(navigator.permissions){const p=await navigator.permissions.query({name:'geolocation'});if(p.state==='granted'&&token===life.current&&!freshPosition(driver,Date.now()))await locate();}}catch{}})();return()=>{life.current++;};},[quickOpen]);
 const nearby=useMemo(()=>SellerVisitService.nearby(data.sellers,driver,now),[data.sellers,driver,now]);
 const filtered=nearby.filter((s:any)=>normalize(s.name+' '+s.address).includes(normalize(query)));
 const seller=data.sellers.find((s:any)=>s.id===sellerId);
 function edit(id:string,visit:any=null){setSellerId(id);setPrevious(visit);draftId.current=crypto.randomUUID();setForm(visit?{packageCount:visit.packageCount??1,waitingMinutes:visit.waitingMinutes===null?'':String(visit.waitingMinutes),grouped:visit.groupedOrderCount>=2,groupedOrderCount:Math.max(2,visit.groupedOrderCount??2),deliveryArea:visit.deliveryArea??'',earning:visit.earning===null?'':String(visit.earning),distanceKm:visit.distanceKm===null?'':String(visit.distanceKm),durationMinutes:visit.durationMinutes===null?'':String(visit.durationMinutes),quality:visit.quality??'normal'}:{...blank});setQuickOpen(false);setFormError('');}
 async function send(visit:any,method='POST'){const r=await fetch('/api/seller-visits',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({visit})}),body:any=await r.json();if(!r.ok)throw new Error(body.error);return body;}
 async function quick(s:any){if(lock.current)return;lock.current=true;setBusy(true);setFormError('');try{
   const visit=pending.current?.sellerId===s.id?pending.current:SellerVisitService.quick(s,driver,Date.now());pending.current=visit;
   await send(visit);pending.current=null;setSaved(visit);setNotice(`Đã ghi +1 lần gặp · ${s.name}`);setQuickOpen(false);await load();
  }catch(e){setFormError((e as Error).message);}finally{lock.current=false;setBusy(false);}}
 async function save(e:React.FormEvent){e.preventDefault();if(!seller||lock.current)return;lock.current=true;setBusy(true);setFormError('');try{
   const visit=SellerVisitService.detailed(seller.id,form,driver,previous,Date.now(),draftId.current);await send(visit,previous?'PUT':'POST');setSaved(null);setNotice(previous?'Đã bổ sung lần gặp; giữ nguyên giờ và GPS.':`Đã ghi nhận · ${seller.name}`);setSellerId(null);await load();
  }catch(e){setFormError((e as Error).message);}finally{lock.current=false;setBusy(false);}}
 const distance=(s:any)=>s.distanceKm===null?'Chưa có GPS shop':s.distanceKm<1?`${Math.round(s.distanceKm*1000)} m`:`${s.distanceKm.toFixed(1)} km`;
 return <>
  {notice&&<div className="quick-toast" role="status"><span>{notice}</span>{saved&&<button onClick={()=>edit(saved.sellerId,saved)}>Bổ sung số kiện / chờ</button>}<button aria-label="Đóng thông báo ghi nhận" onClick={()=>setNotice('')}>×</button></div>}
  <button className="quick-fab" disabled={loading||!!error||busy} onClick={()=>{setFormError('');setQuickOpen(true);}}><Plus size={22}/> Ghi nhận seller</button>
  <Dialog open={quickOpen} onOpenChange={v=>{if(!busy){setQuickOpen(v);setFormError('');}}}><DialogContent className="quick-sheet"><DialogHeader><DialogTitle>Ghi nhận lấy hàng</DialogTitle><DialogDescription>Chọn shop. GPS mới và ở gần shop thì có thể ghi +1 ngay.</DialogDescription></DialogHeader>
   <button className="secondary" onClick={()=>locate()} disabled={gpsBusy||busy}><LocateFixed size={18}/>{gpsBusy?'Đang lấy GPS…':driver?'Làm mới GPS':'GPS của tôi'}</button>{gpsMessage&&<p role="status" className="quick-gps-status">{gpsMessage}</p>}
   <div className="search"><Search size={18}/><input aria-label="Tìm seller để ghi nhận" placeholder="Tìm shop…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
   {formError&&<p className="message" role="alert">{formError}</p>}
   <div className="nearby-sellers">{filtered.map((s:any)=><article key={s.id}><button className="nearby-name" disabled={busy} onClick={()=>edit(s.id)}><strong>{s.name}</strong><span>{driver?distance(s):'Mở biểu mẫu ghi nhận'}</span></button>{s.quickEligible&&<button className="quick-one" disabled={busy} aria-label={'+1 lần gặp '+s.name} onClick={()=>quick(s)}>+1 lần gặp</button>}</article>)}</div>
   {!data.sellers.length&&<button className="primary" onClick={()=>{setQuickOpen(false);onAddSeller();}}>+ Thêm seller</button>}{data.sellers.length>0&&!filtered.length&&<p>Không tìm thấy shop. Thử tên khác.</p>}
   <p className="quick-footnote">+1 chỉ lưu sự xuất hiện; số kiện và chờ bổ sung sau. Cần GPS ≤60 giây, sai số ≤100 m, cách shop ≤250 m. Chỉ thao tác khi đã dừng xe.</p>
  </DialogContent></Dialog>
  <Dialog open={!!sellerId} onOpenChange={v=>{if(!v&&!busy)setSellerId(null);}}><DialogContent className="quick-sheet"><DialogHeader><DialogTitle>{previous?'Bổ sung lần gặp':'Ghi nhận'} · {seller?.name}</DialogTitle><DialogDescription>{previous?'Giữ nguyên lần gặp, giờ và GPS đã ghi.':'Giờ và thứ tự ghi. Các trường ngoài số kiện đều tùy chọn.'}</DialogDescription></DialogHeader>
   <form className="form" onSubmit={save}>
    <label>Số kiện<div className="package-stepper"><button type="button" aria-label="Giảm số kiện nhanh" disabled={form.packageCount<=1} onClick={()=>setForm({...form,packageCount:Math.max(1,form.packageCount-1)})}>−</button><input aria-label="Số kiện ghi nhanh" type="number" min={1} max={1000} required value={form.packageCount} onChange={e=>setForm({...form,packageCount:Number(e.target.value)})}/><button type="button" aria-label="Tăng số kiện nhanh" onClick={()=>setForm({...form,packageCount:Math.min(1000,form.packageCount+1)})}>+</button></div></label>
    <fieldset className="quick-wait"><legend>Thời gian chờ · phút</legend>{WAIT_PRESETS.map(p=><button type="button" aria-pressed={form.waitingMinutes===String(p.minutes)} key={p.label} onClick={()=>setForm({...form,waitingMinutes:String(p.minutes)})}>{p.label}</button>)}</fieldset><p className="quick-footnote">Nút chọn lưu mức 3 / 5 / 10 / 15 phút. Sửa phút chính xác bên dưới nếu cần; bỏ trống là chưa ghi.</p>
    <fieldset className="visit-toggle"><legend>Đơn ghép?</legend><button type="button" aria-pressed={form.grouped} onClick={()=>setForm({...form,grouped:true})}>Có</button><button type="button" aria-pressed={!form.grouped} onClick={()=>setForm({...form,grouped:false})}>Không</button></fieldset>
    <details><summary>Bổ sung phút chờ, số đơn, tiền và km</summary><div className="form"><label>Phút chờ chính xác<input type="number" min={0} max={240} step="any" value={form.waitingMinutes} onChange={e=>setForm({...form,waitingMinutes:e.target.value})}/></label>{form.grouped&&<label>Số đơn ghép<input type="number" min={2} max={1000} required value={form.groupedOrderCount} onChange={e=>setForm({...form,groupedOrderCount:Number(e.target.value)})}/></label>}<div className="visit-inputs"><label>Thu nhập · đ<input type="number" min={0} max={10000000} value={form.earning} onChange={e=>setForm({...form,earning:e.target.value})}/></label><label>Km chuyến<input type="number" min={0} max={2000} step="any" value={form.distanceKm} onChange={e=>setForm({...form,distanceKm:e.target.value})}/></label></div><label>Phút chuyến<input type="number" min={0} max={2880} step="any" value={form.durationMinutes} onChange={e=>setForm({...form,durationMinutes:e.target.value})}/></label><label>Khu giao hàng<select value={form.deliveryArea} onChange={e=>setForm({...form,deliveryArea:e.target.value})}><option value="">Chưa ghi</option>{AREAS.map((a:string)=><option key={a}>{a}</option>)}</select></label><label>Đánh dấu chuyến<select value={form.quality} onChange={e=>setForm({...form,quality:e.target.value})}><option value="normal">Bình thường</option><option value="good">Đơn ngon</option><option value="bad">Đơn xấu</option></select></label></div></details>
    {!previous&&<button className="secondary" type="button" disabled={gpsBusy||busy} onClick={()=>locate()}><LocateFixed size={18}/>{gpsBusy?'Đang lấy GPS…':driver?'Làm mới GPS':'Ghi GPS lần gặp'}</button>}
    {formError&&<p role="alert" className="message">{formError}</p>}<button className="primary quick-save" disabled={busy||!seller}>{busy?'Đang lưu…':previous?'Lưu bổ sung':'Lưu lần lấy hàng'}</button>
   </form>
  </DialogContent></Dialog>
 </>;
}
