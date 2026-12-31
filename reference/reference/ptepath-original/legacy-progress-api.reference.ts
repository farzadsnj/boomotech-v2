import {getDb} from '../../../db';
import {workspace} from '../../../db/schema';
import {eq} from 'drizzle-orm';
const cookieName='pte_learner';
function session(req:Request){
 const value=req.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 const valid=value&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
 return {id:valid?value!:crypto.randomUUID(),existing:!!valid};
}
function response(req:Request,id:string,body:unknown,status=200){const secure=new URL(req.url).protocol==='https:'||req.headers.get('x-forwarded-proto')==='https';return Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Set-Cookie':`${cookieName}=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure?'; Secure':''}`}});}
export async function GET(req:Request){const s=session(req);try{const rows=await getDb().select().from(workspace).where(eq(workspace.id,'learner:'+s.id));return response(req,s.id,rows[0]?JSON.parse(rows[0].data):null);}catch{return Response.json({error:'Could not load progress'},{status:503});}}
export async function PUT(req:Request){const s=session(req);if(!s.existing)return Response.json({error:'Load your workspace first'},{status:401});const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)return Response.json({error:'Invalid origin'},{status:403});if(!req.headers.get('content-type')?.includes('application/json'))return Response.json({error:'JSON required'},{status:415});try{const raw=await req.text();if(raw.length>1500000)return Response.json({error:'Progress is too large'},{status:413});const data=JSON.parse(raw);if(!Array.isArray(data.attempts)||!data.settings||!Array.isArray(data.resolved)||!Array.isArray(data.mocks))return Response.json({error:'Invalid progress'},{status:400});await getDb().insert(workspace).values({id:'learner:'+s.id,data:raw}).onConflictDoUpdate({target:workspace.id,set:{data:raw}});return response(req,s.id,{ok:true});}catch{return Response.json({error:'Progress could not be saved'},{status:503});}}
