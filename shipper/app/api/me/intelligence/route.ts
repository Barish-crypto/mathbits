import {ownedEndpoint,actor} from '@/lib/server/private-database';
import {personalIntelligence,limit} from '@/lib/server/intelligence';
const handler=ownedEndpoint(async(r:Request)=>{if(!await limit('personal'))return Response.json({error:'Hãy chờ một phút rồi thử lại.'},{status:429});let driver=null;if(r.method==='POST'){const body=await r.json() as any;if(body?.expectedAccountId&&body.expectedAccountId!==actor().id)return Response.json({error:'Phiên đăng nhập đã thay đổi.'},{status:403});if(body?.driver){const {latitude,longitude}=body.driver;if(typeof latitude!=='number'||typeof longitude!=='number'||!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return Response.json({error:'GPS không hợp lệ.'},{status:400});driver={latitude,longitude};}}return Response.json(await personalIntelligence(Date.now(),driver),{headers:{'Cache-Control':'no-store'}});},{readOnly:true});
export const GET=handler;
export const POST=handler;
