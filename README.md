# 离子方程式 · 拆解消消乐（联机版）

在原版自包含小游戏基础上升级的**真联机**版本，带账号、快速匹配、房间码对战和双排行榜。

> **部署前要改 3 个地方**（都在下方步骤里详细说明）：
> ① `wrangler.toml` 的 `database_id`　② `wrangler.toml` 的 `ALLOWED_ORIGIN`　③ `frontend/index.html` 顶部 `CONFIG` 的两个地址

## 功能

| 功能 | 说明 |
|---|---|
| 账号系统 | 用户名 + 密码（PBKDF2 加盐哈希，HMAC 签名 token，7 天有效） |
| 单人闯关 | 原版 5 关完整保留，成绩上传闯关榜 |
| 快速匹配 | 系统自动配对在线玩家，凑齊 2 人开战 |
| 房间码对战 | 创建房间生成 6 位码，发给同学输入加入 |
| 联机对战 | **服务器权威**：棋盘、消除、计分、换手全在服务端判定，无法作弊 |
| 排行榜 | 对战榜（胜场/胜率）+ 闯关榜（最高分/星数） |

## 架构

```
GitHub Pages（前端 index.html）
      │  HTTPS / wss://
      ▼
Cloudflare Worker（API 路由 + 认证 + 排行榜）
      ├── D1 数据库      → 用户 / 战绩 / 闯关成绩
      ├── Matchmaker DO  → 全局匹配队列
      └── Room DO        → 每个房间一个，服务器权威对战
```

**全部在 Cloudflare 免费额度内**，课堂规模（一天几节课、每局几分钟）用不完。

## 目录

```
ion-match-online/
├── frontend/
│   ├── index.html      ← 前端（唯一要改地址的文件）
│   └── favicon.svg
└── worker/
    ├── wrangler.toml   ← 部署配置
    ├── schema.sql      ← 数据库表结构
    ├── package.json
    └── src/
        ├── index.js        Worker 入口（路由/认证/排行榜）
        ├── auth.js         PBKDF2 + token
        ├── game.js         棋盘生成/消除判定（与前端数据一致）
        ├── matchmaker.js   匹配器 DO
        └── room.js         对战房间 DO
```

---

## 部署步骤（约 15 分钟）

> 前提：装好 Node.js 18+ 和 npm。下面命令在 `worker/` 目录执行。

### 第 1 步：登录 Cloudflare

```bash
cd ion-match-online/worker
npm install -g wrangler
wrangler login        # 浏览器弹出授权，点同意
```

没有 Cloudflare 账号先去 [dash.cloudflare.com](https://dash.cloudflare.com) 免费注册。

### 第 2 步：创建 D1 数据库

```bash
npx wrangler d1 create ion-match-db
```

命令会输出一段 TOML，类似：

```toml
[[d1_databases]]
binding = "DB"
database_name = "ion-match-db"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

把里面的 `database_id` 复制，粘贴到 `wrangler.toml` 里 `database_id = "REPLACE_WITH_YOUR_D1_DATABASE_ID"` 的位置。

### 第 3 步：初始化数据库表

```bash
# 本地（可选，用于调试）
npx wrangler d1 execute ion-match-db --local --file=schema.sql

# 线上（必做）
npx wrangler d1 execute ion-match-db --remote --file=schema.sql
```

### 第 4 步：设置签名密钥

```bash
npx wrangler secret put JWT_SECRET
# 提示输入时，粘贴一串随机字符，例如用下面命令生成：
openssl rand -hex 32
```

> 这串密钥用来签名登录 token，务必保留。**换密钥会导致所有人掉登录**。

### 第 5 步：配置允许的来源域名

编辑 `wrangler.toml` 的 `[vars] ALLOWED_ORIGIN`，改成你的前端域名：

```toml
[vars]
ALLOWED_ORIGIN = "https://你的用户名.github.io"
```

多个域名用逗号分隔，例如本地调试时加 `http://localhost:8000`。

### 第 6 步：部署 Worker

```bash
npx wrangler deploy
```

成功后会输出 Worker 地址，形如：

```
https://ion-match-online.你的子域名.workers.dev
```

**复制这个地址**，下一步要用。

### 第 7 步：配置前端地址

打开 `frontend/index.html` 顶部，把 `CONFIG` 里的两个占位地址改成你的 Worker 地址：

```js
const CONFIG = {
  API_BASE: 'https://ion-match-online.你的子域名.workers.dev',
  WS_BASE:  'wss://ion-match-online.你的子域名.workers.dev'
};
```

注意：`API_BASE` 用 `https://`，`WS_BASE` 用 `wss://`（WebSocket 专用）。

### 第 8 步：部署前端到 GitHub Pages

```bash
cd ../frontend
git init
git add index.html favicon.svg
git commit -m "deploy ion match"
git branch -M main
git remote add origin https://github.com/你的用户名/你的仓库名.git
git push -u origin main
```

然后到 GitHub 仓库 **Settings → Pages → Source** 选 `main` 分支，保存。
几分钟后访问 `https://你的用户名.github.io/你的仓库名/`，生成二维码即可。

> 如果不想用 GitHub Pages，把 `frontend/` 整个目录传到任何静态托管（Cloudflare Pages、Vercel、腾讯云 COS 静态网站）都行，步骤 7 的前端地址照改。

---

## 本地调试（可选）

```bash
# 终端1：本地 Worker（D1 用 --local 数据）
cd worker
npx wrangler dev --local

# 终端2：本地前端
cd frontend
python3 -m http.server 8000
```

把 `frontend/index.html` 的 `CONFIG` 临时改成：

```js
API_BASE: 'http://localhost:8787',
WS_BASE:  'ws://localhost:8787'
```

浏览器打开 `http://localhost:8000`。

## 免费额度说明

| 资源 | 免费额度 | 课堂用量 |
|---|---|---|
| Workers 请求 | 10 万次/天 | 用不完 |
| Durable Objects 请求 | 10 万次/天（WebSocket 消息约 20:1 折算） | 用不完 |
| D1 存储 | 5 GB / 500 万行读 / 10 万行写每天 | 用不完 |

超出免费额度**只会暂停服务不会扣钱**，第二天恢复。

## 常见问题

- **匹配一直转圈**：确认只有 1 人在匹配时会等待，需要第 2 人点"快速匹配"才会开局。两人都登录后各点一次即可。
- **WebSocket 连不上**：检查 `WS_BASE` 是否用 `wss://`，以及 `ALLOWED_ORIGIN` 是否包含你的前端域名。
- **登录后掉线**：`JWT_SECRET` 是否改过；改过则重新登录。
- **排行榜为空**：对战榜要打完一局才写入，闯关榜要通关至少一关。
- **房间码进不去**：房间码区分大小写逻辑已自动转大写，确认输入 6 位正确字符（去掉了易混淆的 I/O/0/1）。

## 数据来源与参考

- Cloudflare 定价：<https://developers.cloudflare.com/durable-objects/platform/pricing/>
- Durable Objects WebSocket：<https://developers.cloudflare.com/durable-objects/best-practices/websockets/>
- D1 数据库：<https://developers.cloudflare.com/d1/>
