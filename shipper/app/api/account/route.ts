import {getChatGPTUser} from '@/app/chatgpt-auth';
// Sites dispatch consumes the session and supplies the stable, Site-scoped subject.
// Requests with no user identity (including service credentials) cannot claim private rows.
export async function GET(){const user=await getChatGPTUser();return Response.json(user?{user:{id:user.userId,displayName:user.displayName,email:user.email}}:{error:'Hãy đăng nhập để sử dụng dữ liệu cá nhân.'},{status:user?200:401,headers:{'Cache-Control':'no-store'}});}
