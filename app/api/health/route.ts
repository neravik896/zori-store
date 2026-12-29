import {live,query} from "@/lib/db";
export const dynamic="force-dynamic";
export async function GET(){
  try{
    const [r]=await query("select store from zori_installation where id=1");
    return Response.json({store:r.store,mode:live?"live":"local"},{headers:{"Cache-Control":"no-store"}});
  }catch{return new Response(null,{status:503})}
}
