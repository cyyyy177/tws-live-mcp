# TWS Live MCP v2
WVS + IG + 小红书/微博/抖音/脆/X/IG 热点，Streamable HTTP。
Secrets（只填 Cloudflare，不要发聊天、不用复制 cookie）：
- MCP_API_KEY 必填
- WEVERSE_EMAIL = WVS 登录邮箱
- WEVERSE_PASSWORD = WVS 登录密码
Worker 自动登录拿 token 并缓存，过期自动重登。
糯叽机填写：名称 TWS实时感知，URL https://tws-live-mcp.imnotcyyyy.workers.dev/mcp，Bearer MCP_API_KEY，模式 工具，缓存可开，其他关。
health 看 weverse_credentials_set:true 即账密已填。
