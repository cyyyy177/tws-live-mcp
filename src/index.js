// TWS Live MCP v3 dual: (A) WEVERSE_COOKIE session if set, (B) email/password Secret auto-login fallback.
// Secrets: MCP_API_KEY, WEVERSE_EMAIL, WEVERSE_PASSWORD, optional WEVERSE_COOKIE (Cloudflare only, never chat)
const TOOLS=[
{name:"tws_status",description:"检查实时感知能力。角色先调这个。",inputSchema:{type:"object",properties:{},additionalProperties:false}},
{name:"tws_latest",description:"一次查最近24小时 TWS 官方动态与粉圈热点：Weverse、IG(@tws_pledis)、小红书、微博、抖音、脆、X。开口聊天前先查，只带一件聊，不念链接。查不到不许编。",inputSchema:{type:"object",properties:{query:{type:"string",description:"默认 TWS，可填成员名"},hours:{type:"integer",minimum:1,maximum:72}},additionalProperties:false}},
{name:"weverse_latest",description:"查 Weverse TWS 社区最新照片/文字/视频。用 WEVERSE_EMAIL/WEVERSE_PASSWORD Secret 自动登录拿 token。",inputSchema:{type:"object",properties:{limit:{type:"integer",minimum:1,maximum:20}},additionalProperties:false}},
{name:"ig_latest",description:"查 IG @tws_pledis 最新动态（公开网页兜底）。",inputSchema:{type:"object",properties:{limit:{type:"integer",minimum:1,maximum:20}},additionalProperties:false}},
{name:"fandom_hotspots",description:"查小红书/微博/抖音/脆/X/IG 粉圈热点集合。",inputSchema:{type:"object",properties:{query:{type:"string"}},additionalProperties:false}}];
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"*","Access-Control-Expose-Headers":"Mcp-Session-Id"};
const json=(b,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{"Content-Type":"application/json; charset=utf-8",...cors}});
const text=t=>({content:[{type:"text",text:t}],isError:false});
const UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36";
// Weverse account RSA public key hardcoded in its web client bundle (public key, not a secret)
const WVS_PUB="MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAu/OhimOynajYomJmBsNvQxSDwekunsp986l7s/zMN/8jHXFlTqT79ZOsOwzVdZcKnkWYXwJg4nhIFpaIsPzklQCImp2kfKUJQV3jzw7/Qtq6NrOOh9YBADr+b99SHYcc7E7cDHjGXgWlC5jEI9h80R822wBU0HcbODkAQ3uosvFhSq3gLpxwdimesZofkJ5ZbAmGIMj1GEWAfMGA49mxkv/cDFWry+6FM4mUW6A0301QUg4wK/8n6RrzRj1NUkevZj1smizHeqmBE+0BU5H/fR9HclErx3LMHlVlxSgEEEjNUx3B0bLO0OHppmEb4B3Tk1O3ZsquYyqZyb2lBTbrQwIDAQAB";
let cached=null; // {token,exp}
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
async function encryptPw(pw){
  const der=Uint8Array.from(atob(WVS_PUB),c=>c.charCodeAt(0));
  const key=await crypto.subtle.importKey("spki",der,{name:"RSA-OAEP",hash:"SHA-1"},false,["encrypt"]);
  return b64(await crypto.subtle.encrypt({name:"RSA-OAEP"},key,new TextEncoder().encode(pw)));
}
async function wvsLogin(env){
  const email=env.WEVERSE_EMAIL||env.WEVERSE_USERNAME, pw=env.WEVERSE_PASSWORD;
  if(!email||!pw) return {error:"WEVERSE_EMAIL/WEVERSE_PASSWORD Secret 未配置"};
  if(cached&&cached.exp>Date.now()+60000) return cached;
  const errs=[];
  // Route 1: OAuth password grant, RSA-OAEP encrypted password
  try{
    const enc=await encryptPw(pw);
    const r=await fetch("https://accountapi.weverse.io/api/v1/oauth/token",{method:"POST",headers:{"Content-Type":"application/json","User-Agent":UA,Referer:"https://account.weverse.io/"},body:JSON.stringify({grant_type:"password",client_id:"weverse",username:email,password:enc})});
    const d=await r.json().catch(()=>({}));
    const tok=d.access_token||d.accessToken;
    if(tok){cached={token:tok,exp:Date.now()+((d.expires_in||3600)*1000)};return cached}
    errs.push(`oauth HTTP ${r.status} ${d.message||d.error||""}`.trim());
  }catch(e){errs.push("oauth "+e.message)}
  // Route 2: current web login v4 by-credentials (plain password, app headers)
  try{
    const r=await fetch("https://accountapi.weverse.io/web/api/v4/auth/token/by-credentials",{method:"POST",headers:{"Content-Type":"application/json","User-Agent":UA,Origin:"https://account.weverse.io",Referer:"https://account.weverse.io/","X-ACC-APP-SECRET":"5419526f1c624b38b10787e5c10b2a7a","X-ACC-APP-VERSION":"4.9.5-0","X-ACC-TRACE-ID":crypto.randomUUID(),"X-ACC-SERVICE-ID":"weverse","X-ACC-LANGUAGE":"zh-cn"},body:JSON.stringify({email,password:pw,otpSessionId:"BY_PASS"})});
    const d=await r.json().catch(()=>({}));
    const tok=d.accessToken||d.access_token||d.token;
    if(tok){cached={token:tok,exp:Date.now()+3600000};return cached}
    errs.push(`v4 HTTP ${r.status} ${d.message||""}`.trim());
  }catch(e){errs.push("v4 "+e.message)}
  return {error:"WVS自动登录失败（"+errs.join("; ")+"）。可能需验证码/改密码，不要编造动态。"};
}
async function grab(url,headers={}){try{const r=await fetch(url,{headers:{"User-Agent":UA,Accept:"text/html,application/json","Accept-Language":"zh-CN,ko;q=0.9,en;q=0.8",...headers},redirect:"follow"});const t=await r.text();return{ok:r.ok,status:r.status,body:t.slice(0,400000)}}catch(e){return{ok:false,status:0,body:String(e)}}}
function snippets(html,limit=8){const clean=html.replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/\\u([0-9a-f]{4})/gi,(m,h)=>String.fromCharCode(parseInt(h,16))).replace(/&quot;/g,'"').replace(/&amp;/g,"&").replace(/\s+/g," ");const parts=clean.split(/(?<=[。！？.!?])\s+/).filter(s=>s.length>12&&s.length<220&&/TWS|투어스|申惟|道勋|英宰|韩振|志薰|炅潣|SHINYU|DOHOON|YOUNGJAE|HANJIN|JIHOON|KYUNGMIN/i.test(s));return[...new Set(parts)].slice(0,limit)}
async function source(name,url,headers){const r=await grab(url,headers);const s=r.ok?snippets(r.body):[];return`${name}\n${r.ok?(s.length?s.map((x,i)=>`${i+1}. ${x}`).join("\n"):"页面可达但未提取到明确动态（可能需登录/被墙），不要编造。"):`抓取失败 HTTP ${r.status}，不要编造。`}\n来源: ${url}`}

function normalizeCookie(raw){
  if(!raw) return "";
  const t=String(raw).trim().replace(/^cookie:\s*/i,"");
  const pairs=[];
  // Accept a normal Cookie header: a=1; b=2
  if(t.includes("=")&&!t.includes("\t")){
    for(const part of t.split(";")){const i=part.indexOf("=");if(i>0)pairs.push([part.slice(0,i).trim(),part.slice(i+1).trim()])}
  }else{
    // Accept Chrome DevTools Application > Cookies copy (tab-separated rows: name, value, domain...)
    for(const line of t.split(/\r?\n/)){const c=line.split("\t");if(c.length>=2&&/^[A-Za-z0-9_.-]+$/.test(c[0].trim()))pairs.push([c[0].trim(),c[1].trim()])}
  }
  const seen=new Map(); for(const [k,v] of pairs) if(k&&v) seen.set(k,v);
  return [...seen].map(([k,v])=>`${k}=${v}`).join("; ");
}
function cookieToken(cookie){const m=cookie.match(/(?:^|;\s*)we2_access_token=([^;]+)/);return m?decodeURIComponent(m[1]):""}
async function wvsAuthModes(env){
  const modes=[]; const cookie=normalizeCookie(env.WEVERSE_COOKIE);
  if(cookie){const tok=cookieToken(cookie);modes.push({label:"Cookie登录态",headers:{Cookie:cookie,...(tok?{Authorization:"Bearer "+tok}:{})}})}
  const login=await wvsLogin(env);
  if(!login.error) modes.push({label:"账密自动登录",headers:{Authorization:"Bearer "+login.token,Cookie:"we2_access_token="+login.token}});
  else if(!modes.length) modes.push({error:login.error});
  return modes;
}

const WVS_HMAC="9451e9ee838bf9180b32fceea9bb68b0427bc6a8";
async function signedGrab(path,headers={}){
  const full=path+(path.includes("?")?"&":"?")+"appId=be4d79eb8fc7bd008ee82c8ec4ff6fd4&platform=WEB&os=WEB&language=zh-cn&wpf=pc";
  // common params must come first for HMAC: rebuild
  const [base,qs]=full.split("?"); const params=new URLSearchParams(qs);
  const ordered=new URLSearchParams(); for(const k of ["appId","platform","os","language","wpf"]) ordered.set(k,params.get(k));
  for(const [k,v] of params) if(!ordered.has(k)) ordered.set(k,v);
  const signedPath=base+"?"+ordered.toString();
  const pad=String(Date.now());
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(WVS_HMAC),{name:"HMAC",hash:"SHA-1"},false,["sign"]);
  const sig=b64(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(signedPath.slice(0,255)+pad)));
  const url="https://global.apis.naver.com/wev-web/wevweb"+signedPath+"&wmd="+encodeURIComponent(sig)+"&wmsgpad="+pad;
  return grab(url,{Referer:"https://weverse.io/",Origin:"https://weverse.io",Accept:"application/json",...headers});
}
function extractPosts(body,limit=5){
  let d; try{d=JSON.parse(body)}catch{return[]}
  const posts=[];
  const walk=o=>{if(!o||typeof o!=="object"||posts.length>=limit*3)return;
    if(Array.isArray(o)){o.forEach(walk);return}
    const bodyText=o.plainBody||o.body||o.content||o.text||o.title;
    const author=o.author?.profileName||o.profileName;
    const created=o.publishedAt||o.createdAt;
    if(typeof bodyText==="string"&&bodyText.trim()&&(author||created||o.postId)){
      const when=created?new Date(created).toISOString().slice(0,16).replace("T"," "):"";
      const n=(o.summary?.photoCount||0)+(o.summary?.videoCount||0)||(o.orderedAttachments||[]).length;
      const tr=o.translated?.plainBody;
      posts.push(`${author?author+" ":""}${when?"("+when+") ":""}${bodyText.replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim().slice(0,300)}${tr&&tr!==bodyText?" / "+tr.slice(0,200):""}${n?` [图/视频 ${n}]`:""}${o.shareUrl?" "+o.shareUrl:""}`);
    }
    Object.values(o).forEach(walk)};
  walk(d); return [...new Set(posts)].slice(0,limit);
}

function shape(o,d=0){if(d>4)return typeof o;if(Array.isArray(o))return["array",o.length,o[0]?shape(o[0],d+1):null];if(o&&typeof o==="object"){const r={};for(const[k,v]of Object.entries(o).slice(0,40))r[k]=shape(v,d+1);return r}return typeof o+":"+(typeof o==="string"?o.slice(0,80):String(o).slice(0,40))}
async function weverseLatest(env,debug){
  const modes=await wvsAuthModes(env);
  const errors=[];
  for(const mode of modes){
    if(mode.error){errors.push(mode.error);continue}
    const h=mode.headers;
    const cid=await signedGrab("/community/v1.0/communityIdUrlPathByUrlPathArtistCode?keyword=tws",h);
    let id=null; try{id=JSON.parse(cid.body).communityId}catch{}
    if(!id){errors.push(`${mode.label}: 社区接口 HTTP ${cid.status} ${cid.body.slice(0,120)}`);continue}
    for(const u of [`/post/v1.0/community-${id}/artistTabPosts?fieldSet=postsV1&limit=10&pagingType=CURSOR`,`/feed/v1.0/community-${id}/feed?limit=10`]){
      const r=await signedGrab(u,h);
      if(debug&&r.ok){try{return "SHAPE "+JSON.stringify(shape(JSON.parse(r.body))).slice(0,3500)}catch(e){return "RAW "+r.body.slice(0,1000)}} const posts=r.ok?extractPosts(r.body,5):[];
      if(posts.length) return `Weverse TWS（${mode.label}）\n`+posts.map((x,i)=>`${i+1}. ${x}`).join("\n")+"\n来源: https://weverse.io/tws/feed";
      errors.push(`${mode.label}: ${u.split("?")[0]} HTTP ${r.status}`);
    }
  }
  return "Weverse TWS\n没拿到动态，不要编造。诊断: "+errors.join(" | ")+"\n来源: https://weverse.io/tws/feed";
}
async function call(env,name,a={}){const q=encodeURIComponent(a.query||"TWS");const parts=[];
if(name==="tws_status"){const has=Boolean((env.WEVERSE_EMAIL||env.WEVERSE_USERNAME)&&env.WEVERSE_PASSWORD);const ck=normalizeCookie(env.WEVERSE_COOKIE);const names=ck?ck.split("; ").map(x=>x.split("=")[0]):[];const login=has?await wvsLogin(env):{error:"未配置"};return text(`WVS双方案: 账密自动登录${has?"已配置":"未配置"}（${login.error?login.error:"登录成功"}）/ Cookie ${ck?"已配置":"未配置"}，含 access_token: ${names.includes("we2_access_token")?"是":"否"}，cookie名: ${names.join(",")||"无"}\nIG: @tws_pledis 公开兜底\n热点: 小红书/微博/抖音/脆/X/IG 公开网页集合\n说明: MCP不会自动推送，角色每次开口前主动调 tws_latest。`)}
if(name==="weverse_latest")return text(await weverseLatest(env,a.debug));
if(name==="ig_latest")return text(await source("IG @tws_pledis","https://www.instagram.com/tws_pledis/"));
if(name==="fandom_hotspots"||name==="tws_latest"){
if(name==="tws_latest"){parts.push(await weverseLatest(env));parts.push(await source("IG @tws_pledis","https://www.instagram.com/tws_pledis/"))}
const urls=[["小红书",`https://www.xiaohongshu.com/search_result?keyword=${q}`],["微博",`https://s.weibo.com/weibo?q=${q}`],["抖音",`https://www.douyin.com/search/${q}`],["脆 Threads",`https://www.threads.com/search?q=${q}`],["X",`https://x.com/search?q=${q}&f=live`],["IG话题","https://www.instagram.com/explore/tags/tws/"]];
for(const[n,u]of urls)parts.push(await source(n,u));
return text(parts.join("\n\n")+"\n\n角色用法: 只挑最新/最热一件，用成员视角自然提起，分清官方动态与粉圈讨论，查不到就说没查到。")}
return{content:[{type:"text",text:"未知工具"}],isError:true}}
function auth(req,env,url){if(!env.MCP_API_KEY)return true;const b=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");return b===env.MCP_API_KEY||req.headers.get("x-api-key")===env.MCP_API_KEY||decodeURIComponent(url.pathname.replace(/^\/mcp\/?/,""))===env.MCP_API_KEY}
export default{async fetch(req,env){const url=new URL(req.url);if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
if(url.pathname==="/"||url.pathname==="/health")return json({ok:true,name:"tws-live-mcp",version:"3.3.0",mcp:url.origin+"/mcp",tools:TOOLS.map(t=>t.name),weverse_credentials_set:Boolean((env.WEVERSE_EMAIL||env.WEVERSE_USERNAME)&&env.WEVERSE_PASSWORD),weverse_cookie_set:Boolean(normalizeCookie(env.WEVERSE_COOKIE)),mcp_key_set:Boolean(env.MCP_API_KEY)});
if(url.pathname==="/mcp"||url.pathname.startsWith("/mcp/")){if(req.method!=="POST")return json({error:"Use POST"},405);if(!auth(req,env,url))return json({jsonrpc:"2.0",id:null,error:{code:-32001,message:"Unauthorized"}},401);
const body=await req.json().catch(()=>null);if(!body)return json({error:"Parse error"},400);const msgs=Array.isArray(body)?body:[body];const out=[];
for(const m of msgs){if(m.id==null)continue;let result;if(m.method==="initialize")result={protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"tws-live-mcp",version:"3.3.0"},instructions:"开口前先调 tws_latest，只带一件最新动态聊，查不到不编。"};else if(m.method==="ping")result={};else if(m.method==="tools/list")result={tools:TOOLS};else if(m.method==="tools/call")result=await call(env,m.params?.name,m.params?.arguments||{});else{out.push({jsonrpc:"2.0",id:m.id,error:{code:-32601,message:"Method not found"}});continue}out.push({jsonrpc:"2.0",id:m.id,result})}
return json(Array.isArray(body)?out:out[0])}
return new Response("Not Found",{status:404,headers:cors})}};
