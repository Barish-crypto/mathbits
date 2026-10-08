import {validHistory} from './time.mjs';
export function recommendationKey(sellerIds){return [...sellerIds].sort().join('|');}
export function validateRecommendations(value) {
  if(!Array.isArray(value)||value.length>3)throw new Error('Tối đa 3 đề xuất mỗi lần.');
  return value.map(v=>{
    if(v&&Object.keys(v).some(k=>!['name','score','sellerIds','predicted30','predicted60','confidence'].includes(k)))throw new Error('Chỉ lưu tên cụm, điểm và mã seller; không lưu GPS tài xế hoặc dữ liệu khách.');
    if(!v||typeof v.name!=='string'||!v.name.trim()||v.name.length>200||typeof v.score!=='number'||!Number.isFinite(v.score)||v.score<0||v.score>100||!Array.isArray(v.sellerIds)||!v.sellerIds.length||v.sellerIds.length>500||v.sellerIds.some(id=>typeof id!=='string'||!id||id.length>100))throw new Error('Đề xuất không hợp lệ.');
    for(const field of ['predicted30','predicted60','confidence'])if(v[field]!=null&&(typeof v[field]!=='number'||!Number.isFinite(v[field])||v[field]<0||v[field]>(field==='confidence'?1:100)))throw new Error('Điểm dự báo không hợp lệ.');
    const sellerIds=[...new Set(v.sellerIds)];return {name:v.name.trim(),score:v.score,predicted30:v.predicted30??null,predicted60:v.predicted60??null,confidence:v.confidence??null,sellerIds,hotspotKey:recommendationKey(sellerIds)};
  });
}
export class RecommendationService {
  static evaluate(recommendations,visits,now=Date.now()) {
    const rows=recommendations.filter(r=>Date.parse(r.createdAt)<=now).map(r=>({...r,matchedVisit:null}));
    const bySeller=new Map();for(const r of rows)for(const id of r.sellerIds){if(!bySeller.has(id))bySeller.set(id,[]);bySeller.get(id).push(r);}
    for(const list of bySeller.values())list.sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt)||a.id.localeCompare(b.id));
    const seen=new Set();
    for(const v of validHistory(visits,now).sort((a,b)=>Date.parse(a.timestamp)-Date.parse(b.timestamp)||a.id.localeCompare(b.id))){
      if(seen.has(v.id))continue;seen.add(v.id);
      const list=bySeller.get(v.sellerId)||[],stamp=Date.parse(v.timestamp);let lo=0,hi=list.length;
      while(lo<hi){const mid=(lo+hi)>>1;if(Date.parse(list[mid].createdAt)<=stamp)lo=mid+1;else hi=mid;}
      const candidates=[];
      for(let i=lo-1;i>=0;i--){const r=list[i];if(stamp-Date.parse(r.createdAt)>60*60000)break;if(!r.matchedVisit&&stamp<=Date.parse(r.expiresAt))candidates.push(r);}
      candidates.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||b.score-a.score||a.id.localeCompare(b.id));
      if(candidates[0])candidates[0].matchedVisit=v.id;
    }
    return rows.map(r=>({...r,useful:!!r.matchedVisit,pending:!r.matchedVisit&&Date.parse(r.expiresAt)>now}));
  }
  static summarize(recommendations,visits,now=Date.now()) {
    const groups=new Map();
    for(const r of this.evaluate(recommendations,visits,now)){
      const g=groups.get(r.hotspotKey)||{key:r.hotspotKey,name:r.name,shown:0,useful:0,evaluated:0,pending:0};
      g.shown++;if(r.useful)g.useful++;if(r.pending)g.pending++;else g.evaluated++;groups.set(r.hotspotKey,g);
    }
    return [...groups.values()].map(g=>({...g,rate:g.evaluated?g.useful/g.evaluated:null})).sort((a,b)=>b.useful-a.useful||b.evaluated-a.evaluated||a.name.localeCompare(b.name,'vi'));
  }
}
