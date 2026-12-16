// TWS Live MCP: WVS + IG + six-platform hotspots, public-web best effort.
// Secrets: MCP_API_KEY (required), WEVERSE_COOKIE (optional, Stella authorized; set in Cloudflare only)
const TOOLS=[
{name:"tws_status",description:"检查实时感知能力。角色先调这个。",inputSchema:{type:"object",properties:{},additionalProperties:false}},
{name:"tws_latest",description:"一次查最近24小时 TWS 官方动态与粉圈热点：Weverse、IG(@tws_pledis)、小红书、微博、抖音、脆、X。开口聊天前先查，只带一件聊，不念链接。查不到不许编。",inputSchema:{type:"object",properties:{query:{type:"string",description:"默认 TWS，可填成员名"},hours:{type:"integer",minimum:1,maximum:72}},additionalProperties:false}},
{name:"weverse_latest",description:"查 Weverse TWS 社区最新照片/文字/视频。配置 WEVERSE_COOKIE 后用登录态看成员帖。",inputSchema:{type:"object",properties:{limit:{type:"integer",minimum:1,maximum:20}},additionalProperties:false}},
{name:"ig_latest",description:"查 IG @tws_pledis 最新动态（公开网页兜底）。",inputSchema:{type:"object",properties:{limit:{type:"integer",minimum:1,maximum:20}},additionalProperties:false}},
{name:"fandom_hotspots",description:"查小红书/微博/抖音/脆/X/IG 粉圈热点集合。",inputSchema:{type:"object",properties:{query:{type:"string"}},additionalProperties:false}}];
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"*","Access-Control-Expose-Headers":"Mcp-Session-Id"};
const json=(b,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{"Content-Type":"application/json; charset=utf-8",...cors}});
const text=t=>({content:[{type:"text",text:t}],isError:false});
async function grab(url,env,cookie){try{const r=await fetch(url,{headers:{"User-Agent":"Mozilla/5.0",Accept:"text/html,application/json","Accept-Language":"zh-CN,ko;q=0.9,en;q=0.8",...(cookie?{Cookie:cookie}:{})},redirect:"follow"});const t=await r.text();return{ok:r.ok,status:r.status,body:t.slice(0,300000)}}catch(e){return{ok:false,status:0,body:String(e)}}}
function snippets(html,limit=8){const clean=html.replace(/<script[\s\S]*?<\/script>/gi," ").replace(/<style[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/&quot;/g,'"').replace(/&amp;/g,"&").replace(/\s+/g," ");const parts=clean.split(/(?<=[。！？.!?])\s+/).filter(s=>s.length>12&&s.length<220&&/TWS|투어스|申惟|道勋|英宰|韩振|志薰|炅潣|SHINYU|DOHOON|YOUNGJAE|HANJIN|JIHOON|KYUNGMIN/i.test(s));return[...new Set(parts)].slice(0,limit)}
async function source(name,url,env,cookie){const r=await grab(url,env,cookie);const s=r.ok?snippets(r.body):[];return`${r.ok?(s.length?s.map((x,i)=>`${i+1}. ${x}`).join("\n"):"页面可达但未提取到明确动态（可能需登录/被墙），不要编造。"):`抓取失败 HTTP ${r.status}，不要编造。`}\n来源: ${url}`}
async function call(env,name,a={}){const q=encodeURIComponent(a.query||"TWS");const parts=[];
if(name==="tws_status")return text(`WVS登录态: ${env.WEVERSE_COOKIE?"已配置":"未配置（公开页兜底，成员帖可能看不到）"}\nIG: @tws_pledis 公开兜底\n热点: 小红书/微博/抖音/脆/X/IG 公开网页集合\n说明: MCP不会自动推送，角色每次开口前主动调 tws_latest。`);
if(name==="weverse_latest")return text(await source("Weverse TWS","https://weverse.io/tws/feed",env,env.WEVERSE_COOKIE));
if(name==="ig_latest")return text(await source("IG @tws_pledis","https://www.instagram.com/tws_pledis/",env));
if(name==="fandom_hotspots"||name==="tws_latest"){
if(name==="tws_latest"){parts.push(await source("Weverse TWS","https://weverse.io/tws/feed",env,env.WEVERSE_COOKIE));parts.push(await source("IG @tws_pledis","https://www.instagram.com/tws_pledis/",env));}
const urls=[["小红书",`https://www.xiaohongshu.com/search_result?keyword=${q}`],["微博",`https://s.weibo.com/weibo?q=${q}`],["抖音",`https://www.douyin.com/search/${q}`],["脆 Threads",`https://www.threads.com/search?q=${q}`],["X",`https://x.com/search?q=${q}&f=live`],["IG话题","https://www.instagram.com/explore/tags/tws/"]];
for(const[n,u]of urls)parts.push(await source(n,u,env));
return text(parts.join("\n\n")+"\n\n角色用法: 只挑最新/最热一件，用成员视角自然提起，分清官方动态与粉圈讨论，查不到就说没查到。");}
return{content:[{type:"text",text:"未知工具"}],isError:true}}
function auth(req,env,url){if(!env.MCP_API_KEY)return true;const b=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");return b===env.MCP_API_KEY||req.headers.get("x-api-key")===env.MCP_API_KEY||decodeURIComponent(url.pathname.replace(/^\/mcp\/?/,""))===env.MCP_API_KEY}
export default{async fetch(req,env){const url=new URL(req.url);if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
if(url.pathname==="/"||url.pathname==="/health")return json({ok:true,name:"tws-live-mcp",mcp:url.origin+"/mcp",tools:TOOLS.map(t=>t.name),weverse_cookie_set:Boolean(env.WEVERSE_COOKIE),mcp_key_set:Boolean(env.MCP_API_KEY)});
if(url.pathname==="/mcp"||url.pathname.startsWith("/mcp/")){if(req.method!=="POST")return json({error:"Use POST"},405);if(!auth(req,env,url))return json({jsonrpc:"2.0",id:null,error:{code:-32001,message:"Unauthorized"}},401);
const body=await req.json().catch(()=>null);if(!body)return json({error:"Parse error"},400);const msgs=Array.isArray(body)?body:[body];const out=[];
for(const m of msgs){if(m.id==null)continue;let result;if(m.method==="initialize")result={protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"tws-live-mcp",version:"1.0.0"},instructions:"开口前先调 tws_latest，只带一件最新动态聊，查不到不编。"};else if(m.method==="ping")result={};else if(m.method==="tools/list")result={tools:TOOLS};else if(m.method==="tools/call")result=await call(env,m.params?.name,m.params?.arguments||{});else{out.push({jsonrpc:"2.0",id:m.id,error:{code:-32601,message:"Method not found"}});continue}out.push({jsonrpc:"2.0",id:m.id,result})}
return json(Array.isArray(body)?out:out[0])}
return new Response("Not Found",{status:404,headers:cors})}};
