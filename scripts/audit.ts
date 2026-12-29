import {groupExport,recognize} from "../lib/parser";
import {readFileSync} from "node:fs";
const data=JSON.parse(readFileSync(process.argv[2]+"/result.json","utf8"));
const groups=groupExport(data,"-100"+data.id);
for(const g of groups){
 const a=recognize(g.text,g.entries.map(e=>e.path),g.key);
 console.log([g.entries[0].id,g.entries.length,a.ignore?"ignore":a.product.status,a.product.name.slice(0,28),a.product.category,a.product.price,a.product.old,a.product.variants.map(v=>v.size).join(","),a.reason].join("\t"));
}
