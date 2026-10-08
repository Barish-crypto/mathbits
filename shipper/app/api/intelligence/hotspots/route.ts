import {ownedEndpoint} from '@/lib/server/private-database';
import {communityIntelligence,limit} from '@/lib/server/intelligence';
export const GET=ownedEndpoint(async()=>{if(!await limit('community'))return Response.json({error:'Hãy chờ một phút rồi thử lại.'},{status:429});return Response.json(await communityIntelligence(),{headers:{'Cache-Control':'no-store'}});});
