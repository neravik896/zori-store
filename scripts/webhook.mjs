const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret, TELEGRAM_CHANNEL_ID: channel, SITE_URL: url }=process.env;
if(!token?.startsWith("9243951362:") || !/^[A-Za-z0-9_-]{32,128}$/.test(secret||"") || !url?.startsWith("https://") || url!==new URL(url).origin || !/^-100\d+$/.test(channel||""))throw Error("Incomplete ZORI settings");
async function call(method,payload={}){
 const r=await fetch("https://api.telegram.org/bot"+token+"/"+method,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}).catch(()=>null);
 if(!r?.ok)throw Error("Telegram error: "+method);
 return (await r.json()).result;
}
const me=await call("getMe");
if(me.username!=="zory_store_bot"||me.id!==9243951362)throw Error("Unexpected bot");
if(channel!=="-1003943331997")throw Error("Incorrect export ID");
let connected=false;
try{
 const chat=await call("getChat",{chat_id:channel});
 const member=await call("getChatMember",{chat_id:channel,user_id:me.id});
 connected=chat.type==="channel" && String(chat.id)===channel && member.status==="administrator";
}catch{}
console.log("ZORI channel administrator:",connected);
const prior=await call("getWebhookInfo");
const hook=url+"/api/telegram";
if(prior.url&&prior.url!==hook)throw Error("Bot already connected to another address");
const probe=await fetch(url+"/api/health",{redirect:"error"});
const health=await probe.json();
if(!probe.ok||health.store!=="ZORI STORE"||health.mode!=="live")throw Error("Check site before connecting");
await call("setWebhook",{url:hook,secret_token:secret,drop_pending_updates:false,allowed_updates:["message","channel_post","edited_channel_post","callback_query","my_chat_member"]});
await call("setChatMenuButton",{menu_button:{type:"web_app",text:"Магазин",web_app:{url}}});
await call("setMyCommands",{commands:[{command:"start",description:"Відкрити ZORI STORE"},{command:"catalog",description:"Каталог і контакти"}]});
if((await call("getWebhookInfo")).url!==hook) throw Error("Webhook not ready");
console.log("ZORI STORE Telegram webhook verified");
