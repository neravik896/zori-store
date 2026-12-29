// The webhook runs the queue immediately. A server process retries transient failures.
export async function register(){
  if(process.env.NEXT_RUNTIME!=="nodejs" || process.env.NEXT_PHASE==="phase-production-build" || process.env.STORE_MODE!=="live" || process.env.ORDER_WORKER!=="true")return;
  const {drain}=await import("./lib/telegram");
  let busy=false;
  const timer=setInterval(async()=>{if(busy)return;busy=true;try{await drain()}catch{console.error("ZORI queue unavailable")}finally{busy=false}},60000);
  timer.unref();
}
