import {getChatGPTUser} from '@/app/chatgpt-auth';
import {env} from 'cloudflare:workers';
export async function GET(){const user=await getChatGPTUser();return Response.json(user?{user:{id:user.userId,displayName:user.displayName,email:user.email},legacyOwner:user.userId===(env as unknown as {LEGACY_OWNER_SUB?:string}).LEGACY_OWNER_SUB}:{error:'Hãy đăng nhập để sử dụng dữ liệu cá nhân.'},{status:user?200:401,headers:{'Cache-Control':'no-store'}});}
