import { decay, ageDays, clock, vietnamTime } from './time.mjs';
export function hasCoordinates(p) { return typeof p.latitude==='number' && Number.isFinite(p.latitude) && Math.abs(p.latitude)<=90 && typeof p.longitude==='number' && Number.isFinite(p.longitude) && Math.abs(p.longitude)<=180; }
export function distanceKm(a,b) { const rad=v=>v*Math.PI/180;const dlat=rad(b.latitude-a.latitude),dlng=rad(b.longitude-a.longitude);const h=Math.sin(dlat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dlng/2)**2;return 6371*2*Math.atan2(Math.sqrt(Math.min(1,h)),Math.sqrt(Math.max(0,1-h))); }
export function distanceMultiplier(km) { return km===null ? 1 : km<1 ? 1.10 : km<3 ? 1.05 : km<=5 ? 1 : km<=8 ? .90 : .75; }
export function clusterSellers(sellers,radiusKm=.8) {
  const rows=sellers.filter(hasCoordinates),parent=rows.map((_,i)=>i);
  const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++)if(distanceKm(rows[i],rows[j])<radiusKm)parent[root(j)]=root(i);
  const groups=new Map();for(let i=0;i<rows.length;i++){const key=root(i);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(rows[i]);}return [...groups.values()];
}
export class HotspotService {
  static build(sellers,now=Date.now(),driver=null) {
    const clusters=clusterSellers(sellers);
    return clusters.map(members=>{
      const contributions=members.map(s=>({seller:s,value:s.score.adjusted*s.activity.probability*(s.lastSeen?decay(s.lastSeen,now):0)})).sort((a,b)=>b.value-a.value);
      const anchor=contributions[0].seller,raw=contributions.reduce((a,c)=>a+c.value,0);
      const active=members.filter(s=>!s.activity.insufficient&&s.activity.probability>=.4),strong=members.filter(s=>s.score.adjusted>80),recent=members.filter(s=>s.lastSeen&&ageDays(s.lastSeen,now)<14);
      const reliable=members.filter(s=>!s.activity.insufficient);
      const eligible=reliable.length>=2||reliable.some(s=>s.score.confidence>.8);
      // Bounded absolute score, independent of other clusters; new clusters cannot inflate themselves to 100.
      const quality=100*(1-Math.exp(-raw/150)),baseScore=eligible?quality:Math.min(quality,39);
      const km=driver&&hasCoordinates(driver)?distanceKm(driver,anchor):null;
      const score=Math.min(100,baseScore*distanceMultiplier(km));
      const confidence=raw?contributions.reduce((a,c)=>a+c.value*c.seller.score.confidence,0)/raw:0;
      const window=anchor.activity.window;
      const t=vietnamTime(now),minute=t.hour*60+t.minute;
      const within=window&&[minute-1440,minute,minute+1440].some(m=>m>=window.from&&m<=window.to);
      const predictedUntil=eligible&&anchor.activity.probability>=.6&&within?clock(window.to):null;
      return {id:members.map(s=>s.id).sort().join('|'),name:`Quanh ${anchor.name}`,address:anchor.address,latitude:anchor.latitude,longitude:anchor.longitude,members,activeCount:active.length,strongCount:strong.length,recentCount:recent.length,eligible,confidence,raw,baseScore,score,distanceMultiplier:distanceMultiplier(km),distanceKm:km,level:!eligible?'Chưa đủ dữ liệu':score>=60?'Cao':score>=40?'Trung bình':'Thấp',window:window?`${clock(window.from)}–${clock(window.to)}`:null,predictedUntil,explanations:[`${active.length} seller thường hoạt động giờ này`,`${strong.length} seller có điểm đã điều chỉnh > 80`,`${recent.length} seller xuất hiện trong 14 ngày gần đây`,window?`Khung nổi bật của ${anchor.name}: ${window.label}`:'Chưa đủ lịch sử để xác định khung tốt']};
    }).filter(h=>h.raw>0).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  }
}
