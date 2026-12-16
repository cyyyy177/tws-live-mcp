# TWS Live MCP v3 双方案（2026-12-16）

Stella 要的两套都在这一版里，不用二选一：

- **方案 A 账密自动登录**：Cloudflare Secret `WEVERSE_EMAIL` + `WEVERSE_PASSWORD`，Worker 自己登录拿 token，过期重登。风险：可能被 reCAPTCHA/风控挡，未用真账号验证。
- **方案 B Cookie 登录态兜底**：可选 Secret `WEVERSE_COOKIE`。填了就先用它，拿不到动态再自动切回方案 A。Cookie 过期后要重填一次。

## Cookie 怎么拿（电脑 Chrome，只在方案 A 被验证码挡时才需要）

1. Chrome 打开 weverse.io 并登录，打开 TWS 社区页面。
2. 按 F12 → Application（应用）→ 左边 Storage → Cookies → `https://weverse.io`。
3. 在右边表格里点第一行，按 Ctrl+A 全选，再 Ctrl+C 复制。
4. 到 Cloudflare Worker `tws-live-mcp` → Settings → Variables and Secrets（Production）→ Add，名字填 `WEVERSE_COOKIE`，勾 Secret，Value 直接粘贴刚才复制的整段，部署。
5. v3 会自己把这种表格格式整理成 Cookie，不用手动改格式。不要把 Cookie 发到聊天里。

也可以粘正常的 Cookie 头格式（`名字=值; 名字=值`），两种都认。

## 验证

部署后打开 `https://tws-live-mcp.imnotcyyyy.workers.dev/health`：
- `version` 应为 `3.0.0`
- `weverse_credentials_set: true` = 方案 A 已填
- `weverse_cookie_set: true` = 方案 B 已填（没填是 false，正常）

本地已测：语法通过；health 三种情况（都没填 / Cookie 头格式 / DevTools 表格格式）都正确识别。真账号能不能登录、能不能抓到 TWS 动态，要部署后实测，不能保证。
