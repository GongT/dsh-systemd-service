# AGENTS.md

给后续在本仓库工作的代理/开发者的项目速查。先读本文件，再按需读源码；不要一上来通读 `client.js` 和 `lib/host/runtime.js`。

## 任务收尾规则

- 每个任务最终完成前执行一次 `git commit`，提交到当前分支；提交信息用简洁的中文说明改了什么。
- 提交前检查 `git status --short` 和 `git diff --stat`，不要误提交日志、临时文件、`node_modules/` 或 `.vscode/local-history/`。
- 用户明确要求不提交时以用户指令为准；默认不要 `git push`。

## 项目概述

`@gongt/dsh-systemd-service` 是一个 DeepSeek Harness（DSH）插件，把当前 `dsh web` 安装为 systemd socket-activated 服务，并在 DSH 设置页提供安装、卸载、状态查看和启停控制。

- 仅支持 Linux + systemd，固定启动 `dsh web`。
- 包版本和 DSH 要求以 `package.json` 为准；当前为 ESM、包版本 1.1.0、`engines.dsh >=0.3.0-rc.1`。
- system 作用域和 user 作用域都把 unit 写入 root 拥有的 `/usr/local/lib/systemd/{system,user}`，因此安装需要 root；启动已安装的 user unit 不需要 root。
- 发布走 GitHub Actions：push 到 `master` 时检查 JS 语法和 `npm pack --dry-run`，后续流程可能发布 npm 包。
- 不要读取或编辑 `.vscode/local-history/`；该目录是编辑器本地历史，已被 gitignore。

## 架构与运行链路

浏览器 Settings 页调用 Host 插件暴露的 JSON RPC：

```text
浏览器 Settings (client.js)
  -> ctx.connection.rpc.call('/dsh-systemd', endpoint, payload)
  -> Host 插件 (index.js)
  -> SystemdRuntime (lib/host/runtime.js)
  -> units.js / exec.js / store.js
```

实际 systemd 调用链：

```text
浏览器
  -> deepseek-harness.socket
  -> systemd-socket-proxyd
  -> 127.0.0.1:<internalPort>
  -> dsh web
```

`dsh web` 不消费继承的监听 fd，所以由 socket unit 持有每个公网、局域网或 unix socket 端点，再由 `systemd-socket-proxyd` 转发到回环端口。proxy 使用 `BindsTo=deepseek-harness.service`：后端空闲退出会带下 proxy，已启用的 socket 保留并可在下一次连接时重新拉起整条链。

## 文件地图

| 文件 | 作用 |
|---|---|
| `index.js` | Host 插件入口；导出 `name` 和 `apply(ctx, config)`，创建 `SystemdRuntime`，注册 `/dsh-systemd` prefix route。 |
| `client.js` | 浏览器端单文件 bundle；`window.__ModuleLoader__.load(...)` 加载手写 React 设置页，不引入裸 import。 |
| `lib/host/runtime.js` | 核心运行时：RPC 分发、安装/卸载/控制、状态聚合、systemctl/notify、guest、入口 URL、空闲退出。 |
| `lib/host/units.js` | unit 名称、路径、已部署文件清单、launcher 和 systemd unit 渲染器。 |
| `lib/host/store.js` | `DSH_HOME`、默认值、选项归一化、持久化和公共 URL 计算。 |
| `lib/host/exec.js` | 直接 `execFile` 调用 systemctl 等命令，30 秒超时；禁止 shell 拼接参数。 |
| `scripts/fix-zod.sh` | 安装到 `/usr/local/libexec/dsh/fix-zod.sh`；幂等修复 DSH/pnpm 的 zod 链接。 |
| `scripts/icon.mjs` | `npm run icon` 生成图标资源。 |
| `cordis.patch.yml` | 插件 patch 配置：notify、autoExit、idleTimeoutSeconds、idleCheckIntervalSeconds 默认值。 |
| `locale/en.json`、`locale/zh.json` | 插件元数据文案；设置页文案主要位于 `client.js` 的 `en`/`zh` 对象。 |
| `docs/`、`README.md`、`README.zh.md` | 详细文档和中英文用户说明。 |

添加或删除文件后更新本文件的文件地图。

## 安装产物与关键路径

### Harness 与插件数据

- Harness home：优先 `DSH_HOME`，否则 `~/.dsh`。
- 插件数据目录：`$DSH_HOME/data/systemd-service/`
  - `options.json`：Settings 页保存的选项。
  - `entry-url`：带登录 token 的入口 URL，权限 0600。
  - `host.log`：Host 激活和通道失败日志，超过 64KB 轮转。
  - `deepseek-harness.env`：用户环境变量文件；安装时仅在不存在时创建空文件，永不覆盖或删除。

### systemd 文件

| 作用域 | 目录 |
|---|---|
| system | `/usr/local/lib/systemd/system` |
| user | `/usr/local/lib/systemd/user` |

生成和支持文件：

| 文件 | 作用 |
|---|---|
| `deepseek-harness.socket` | 每个监听地址一个 `ListenStream=`；`Accept=no`；`Service=deepseek-harness-proxyd.service`；`WantedBy=sockets.target`。 |
| `deepseek-harness-proxyd.service` | `systemd-socket-proxyd 127.0.0.1:<internalPort>`；`BindsTo=deepseek-harness.service`。 |
| `deepseek-harness.service` | `Type=notify`、`NotifyAccess=all`；读取可选 `/etc/default/deepseek-harness` 和用户 env 文件；执行 fix-zod 和 launcher；无 `[Install]`。 |
| `/usr/local/libexec/dsh/deepseek-harness-launch` | POSIX `sh` launcher；顶部保存 `# dsh-systemd-options: <json>`，并将设置固化为 `dsh web` 参数。 |
| `/usr/local/libexec/dsh/fix-zod.sh` | 每次安装从仓库脚本复制。 |

旧 unit 名称 `dsh-web.socket`、`dsh-web-proxyd.service`、`dsh-web.service` 等会在安装和卸载时通过 `retireLegacy()` 清理。

## Host RPC 协议

- 通道：`CHANNEL = '/dsh-systemd'`。
- 请求：`POST`，JSON `{ rpcId, method, payload }`。
- 响应：`{ type: 'server-response', rpcId, result: { ok: true, value } | { ok: false, error: { code, message, details } } }`。
- `SystemdRuntime.handle()` 支持：
  - `status`
  - `save-options`
  - `install`
  - `uninstall`
  - `control`，payload 为 `{ target: 'socket' | 'service', action }`
- 新增 RPC 方法时同步修改 `runtime.handle()` 和 `client.js`。

## 安装选项与状态

字段与默认值以 `lib/host/store.js` 的 `defaultOptions()` 和 `normalizeOptions()` 为准：

- `scope`: `'system' | 'user'`
- `listen`: 至少一个监听地址；格式为 `host:port` 或绝对 unix socket 路径。
- `internalPort`: `dsh web` 回环端口，默认 8890；不得等于任何监听端口。
- `trustedHosts`: 数组，launcher 将生成重复的 `--trusted-host` 参数。
- `guest`: 是否启用 `/guest` 免 token 入口。
- `autoExit`: 是否空闲退出。
- `idleTimeoutSeconds`: 30–86400，默认 60 秒。
- `workdir`: service 的工作目录。

状态与持久化语义：

- `options`：Settings 页保存的配置。
- `applied`：已安装 unit 和 launcher 中实际生效的配置。
- `pending`：保存后尚未重新安装。
- `status()` 返回 `platform`、`process`、`idle`、`install`、`socket`、`proxy`、`service`、`options`、`applied`、`pending`、`publicUrl`、`guest`、`entry`、`installPaths`、`log`。
- `inspectInstall()` 检查 system 和 user 两个作用域；必需文件齐全才算 installed，env 文件仅展示，不影响完整性。

## 环境变量与 launcher

`deepseek-harness.env` 保存用户希望传给 Harness 的变量，不保存安装选项。标准格式为一行一个 `KEY=value`。

服务按以下顺序读取，后者覆盖前者：

1. service unit 中固化的 `Environment=` 默认值：`DSH_HOME`、`PATH`、`HOME`、非空 `NODE_PATH`。
2. `EnvironmentFile=-/etc/default/deepseek-harness`：可选的系统默认值，文件不存在时忽略。
3. `EnvironmentFile=~/.dsh/data/systemd-service/deepseek-harness.env`：用户按安装保存的变量。

launcher 固化 `PATH`、`DSH_HOME`、`HOME`、`NODE_PATH`、dsh 入口、proxyd 路径和 `DSH_SYSTEMD_*` 环境变量。修改这些值时同步检查 `renderContext()`、`shellQuote()` 和 `systemdEnvironment()`。

## 认证、入口与探活

- 每个 `dsh web` 进程都会通过认证 token 包生成新的登录 token；签名 Cookie 的密钥持久，默认有效期 30 天。
- 插件监听 `webserver/entry-url` 收集带 token 的入口 URL，并写入 `entry-url`；插件重载后主动 emit 再收集一次。
- 页面应基于浏览器实际打开的 authority 构造登录和 `/guest` 链接，而不是直接使用配置中的监听地址；代理、unix socket 和 LAN 地址可能都不相同。
- 开启 guest 后，插件自行创建 owner Peer 并注册 `AuthenticationProvider`。
- 匿名 `GET /guest` 发放 HttpOnly、SameSite=Lax 的 `dsh-guest-entry` Cookie 后相对重定向到 `./`；不依赖 launch token。
- `/guest` 注册失败时回退到已收集的入口 URL，只取 `token` 值并相对重定向。
- Cookie 每进程生成；服务重启后需要重新访问 `/guest`。
- `/guest` 是匿名路由，但所有新增匿名路由必须显式设置 `auth: 'anonymous'`，且不能返回敏感状态。
- 匿名 `GET/HEAD /dsh-systemd/ready` 返回 `{ok:true, ready:true}`，设置 `Cache-Control: no-store`，用于重启后的轮询。
- WebServer 仍拒绝跨站和外部 authority；生产网络暴露时需自行在反向代理层保护 `/guest`。
- `/guest` 会让任何能够到达监听地址的用户免除手动 token；不可信网络中应关闭 guest。
- 登录页面使用 DSH 0.3 发布的 `webserver/entry-url`；guest 使用同一版本的 `connection.authentication` registry。`engines.dsh >=0.3.0-rc.1`，低于此版本不应运行插件。

## 控制与就绪行为

页面显示当前进程是否为 systemd service、socket 是否启用和 active、监听地址、公共 URL，并提供 socket/service 的 start、stop、restart，以及 socket 的 enable/disable。

- 启动 socket 后应额外打开一次连接，使 systemd 立即激活服务，而不是等待真实浏览器请求。
- 停止或重启当前 service 时，页面需要第二次确认，并延时 2 秒后轮询一次 `/dsh-systemd/ready`，每秒一次。
- 首个成功响应来自重启后的进程；轮询本身可按需激活 socket；随后页面导航到 `/guest` 获取新 guest 会话。
- 就绪使用 `systemd-notify --ready` 报告；等待 webServer 最长 45 秒，收集入口 URL 最长 8 秒。
- 禁用插件时，服务会一直等待 notify，直到 `TimeoutStartSec` 超时。
- service unit 没有 `[Install]`；不能 enable service/proxy，只能 enable socket。

## 安装、卸载与空闲退出

- `install()` 先检查 root、端口冲突、dsh 入口和 `systemd-socket-proxyd`；写文件后 daemon-reload 并 enable socket。
- 安装进程本身是 service 时不要 try-restart 自己。
- `uninstall()` 停止并 disable unit，删除所有生成文件和已部署 env/options 产物，然后 daemon-reload。
- 环境变量文件 `deepseek-harness.env` 由安装器创建，不会覆盖或删除已有内容。
- 修改 `scripts/fix-zod.sh` 后必须重新安装，才会更新部署副本。
- `autoExit` 仅在当前进程是 systemd service 时启用。
- 定期检查 `hasLiveClient()`（typertGateway）和 `isBusy()`（agents.list 中存在 running）；连续空闲超过阈值后先 `systemd-notify --stopping` 再 SIGTERM 自己，5 秒后兜底 `systemctl stop`。
- `trackActivity()` 监听 `agent/status`、`agent/created`、`agent/disposed`、`session/event`、`tool/result`、`subagent/start`、`subagent/end` 等事件刷新活动时间。

## systemctl 与转义约定

- `systemctl` 使用 `execFile` 直接调用，禁止 shell 拼接。
- scope 为 user 时添加 `--user`；处理 `XDG_RUNTIME_DIR`，并删除 `INVOCATION_ID`。
- 启动脚本和 unit 环境变量使用仓库现有转义函数，不自行拼接 shell/systemd 字符串。
- unix-socket-only setup 没有可广告 URL；前端拥有该 socket 时，应把前端 authority 填入 trusted hosts。
- Removing bundle alone 不会删除已安装 unit；卸载必须使用页面的 Uninstall 或等价逻辑。

## 修改约定

- 改用户可见文案：同步 `client.js` 的 `en`/`zh`，并按需更新 `locale/*.json`。
- 改配置字段：同步 `store.js`、`runtime.js` 的 `sameSettings()`/`status()`、`units.js`、`client.js`、本文件和中英文 README。
- 改 unit 名称或路径：同步 `units.js` 常量、`LEGACY_NAMES`、本文件和 README。
- 改匿名路由：显式设置 `auth: 'anonymous'`，验证跨站和 authority 防护，不暴露敏感状态。
- `client.js` 是手写 React，没有构建步骤；保持可直接加载，不引入裸 import。

## 开发与验证

仓库没有测试套件、lint 或 typecheck 脚本。最小验证：

```bash
# 与 CI 一致的 JS 语法检查
git ls-files -z '*.js' | xargs -0 -r -n1 node --check

# 检查 npm 包内容
npm pack --dry-run
```

涉及 shell 时可额外执行 `bash -n scripts/fix-zod.sh`。涉及真实 systemd 时，不要自动重启或停止共享环境中的服务；验证结果或操作步骤由用户自行执行。
