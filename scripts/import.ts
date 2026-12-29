import { readFile, realpath, writeFile } from "node:fs/promises";
import { sep, resolve } from "node:path";
import { groupExport, recognize } from "../lib/parser";
import { query, live } from "../lib/db";
import { saveImage } from "../lib/photos";
import { channel, importGroup } from "../lib/telegram";

type Decision={current?:boolean;review?:string;price?:number;category?:string;skip?:boolean};
async function main(){
  const root=await realpath(process.argv[2]);
  const source=JSON.parse(await readFile(resolve(root,"result.json"),"utf8"));
  if(!source.id||"-100"+source.id!==channel || !["public_channel","private_channel"].includes(source.type))throw Error("Unexpected channel");
  const decisions:Record<number,Decision>=JSON.parse(await readFile(process.argv[3],"utf8"));
  const apply=process.argv.includes("--apply");
  if(apply&&!live)throw Error("Use live mode for persistent imports");
  const known=apply ? new Set((await query("select message_id from telegram_posts where channel=$1",[channel])).map(r=>Number(r.message_id))) : new Set();
  const records:{id:number;name:string;price:number;old:number;photos:number;status:string;reason:string}[]=[];
  const groups=groupExport(source,channel).reverse();
  const processNext=async()=>{
    while(groups.length){
      const g=groups.shift()!,id=g.entries[0].id;
      const d=decisions[id]||{};
      if(d.skip||g.entries.some(e=>known.has(e.id)))continue;
      const current=d.current===true;
      const images:string[]=[];
      for(const e of g.entries){
        if(!/^photos\/[^/]+\.(?:jpg|png|jpeg|webp)$/i.test(e.path))continue;
        const path=await realpath(resolve(root,e.path)).catch(()=>"");
        if(path.startsWith(root+sep+"photos"+sep))images.push(path);
      }
      const raw=recognize(g.text,images,g.key,undefined,"",undefined,current);
      if(raw.ignore)continue;
      let listing=g.text;
      if(d.category)listing+="\nКатегорія: "+d.category;
      if(d.price){
        if(!raw.product.price||d.price>=raw.product.price)throw Error("Check previous price #"+id);
        listing=listing.replace(/^.*ц[іе]на.*$/im,"Було "+raw.product.price+" грн\nЗараз "+d.price+" грн");
      }
      const review=d.review||(!current&&raw.product.status!=="sold"?"Наявність не підтверджена актуальним переліком":"")||(images.length!==g.entries.length?"Бракує фото":"");
      const parsed=recognize(listing,images,g.key,undefined,"",undefined,current);
      const p=parsed.product;
      let status:string=review&&p.status==="active"?"draft":p.status;
      if(apply&&images.length){
        const entries=[];
        for(const e of g.entries){
          const path=resolve(root,e.path);
          if(images.includes(path))entries.push({...e,url:await saveImage(await readFile(path))});
        }
        if(entries.length)status=await importGroup({album:g.album,entries},{current,review,listing});
      }
      records.push({id,name:p.name,price:p.price,old:p.old,photos:images.length,status,reason:[review,parsed.reason].filter(Boolean).join(" · ")});
      if(apply)console.log(id,status,images.length);
    }
  };
  await Promise.all([processNext(),processNext(),processNext()]);
  records.sort((a,b)=>a.id-b.id);
  if(process.env.ZORI_REPORT)await writeFile(process.env.ZORI_REPORT,JSON.stringify(records,null,2));
  console.log("Summary",records.reduce((a,r)=>({...a,[r.status]:(a[r.status]||0)+1}),{} as Record<string,number>));
}
main().then(()=>process.exit(0)).catch(e=>{console.error("Import failed",e.code||e.name,e.issues?.[0]?.path);process.exit(1)});
