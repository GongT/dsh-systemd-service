# AGENTS.md

给后续在本仓库工作的代理/开发者的项目速查。先读本文件，再按需读源码；不要一上来通读 `client.js` 和 `lib/host/runtime.js`。

## 任务收尾规则（必须执行）

- **每个任务最终完成前执行一次 `git commit`**，把本次任务的改动提交到当前分支，提交信息用简洁的英文或中文说明改了什么。
- 提交前先看 `git status` / `git diff`，确认包含本次改动且没有误提交临时文件、日志、`.vscode/` 等（这些已在 `.gitignore` 中忽略）。
- 用户明确要求不提交时以用户指令为准；不要 `git push`，除非用户明确要求。

## 项目是什么

`@gongt/dsh-systemd-service` 是一个 DeepSeek Harness（DSH）插件，把当前 `dsh web` 作为 **systemd socket-activated 服务**运行，并在 DSH 设置页提供安装、卸载、状态查看和启停控制。

- 仅支持 Linux + systemd，服务固定运行 `web` profile。
- 安装需要 root（system 和 user 作用域都写入 root 拥有的 `/usr/local/lib/systemd/...`）；启动 user unit 不需要 root。
- 包版本 1.1.0，ESM（`"type": "module"`），DSH `engines` 要求 `>=0.3.0-rc.1`。
- 发布走 GitHub Actions：push 到 `master` 时检查 JS 语法、`npm pack --dry-run`、版本是否已发布，然后 `npm publish` 并创建 GitHub release。改版本号要同步 `package.json`。

## 架构一眼看懂

```
浏览器 Settings 页 (client.js)
   │  ctx.connection.rpc.call('/dsh-systemd', endpoint, payload)
   ▼
Host 插件 (index.js)
   │  注册 WebServer prefix 路由 /dsh-systemd，转发 JSON RPC
   ▼
SystemdRuntime (lib/host/runtime.js)
   ├─ 生成/写入 unit 与启动脚本 (lib/host/units.js)
   ├─ 调用 systemctl / systemd-notify (lib/host/exec.js)
   ├─ 管理 /guest 免 token 入口和 /dsh-systemd/ready 探活
   └─ 空闲检测：无浏览器客户端且无 Agent 运行时自动退出
```

运行链路：

```
浏览器 → deepseek-harness.socket (systemd 监听 host:port 或 unix socket)
       → systemd-socket-proxyd → 127.0.0.1:<internalPort> (dsh web)
```

`dsh web` 不能直接消费继承的监听 fd，所以公网/局域网端点由 socket unit 持有，再由 `systemd-socket-proxyd` 转发到回环端口。proxy unit 用 `BindsTo=deepseek-harness.service`，后端空闲退出时 proxy 一并停止；socket 仍启用，下一次连接会重新拉起整条链。

## 文件地图

| 文件 | 作用 |
|---|---|
| `index.js` | Host 插件入口：导出 `name`、`apply(ctx, config)`；创建 `SystemdRuntime`，注册 `/dsh-systemd` 前缀路由（失败重试 12 次、间隔 1.5s），处理浏览器 RPC envelope。 |
| `client.js` | 浏览器端单文件 bundle：`window.__ModuleLoader__.load(...)`，React 设置页（无值导入 DSH Client 包）。调用 Host 的 RPC，渲染状态、安装表单、控制按钮、文件列表和日志。 |
| `lib/host/runtime.js` | 核心类 `SystemdRuntime`：RPC 分发、安装/卸载/控制、状态聚合、systemctl/notify、guest 会话、入口 URL、空闲退出。改动最常落在这里。 |
| `lib/host/units.js` | 常量与生成器：unit 名称、路径、`filesFor()`、`renderLauncher()`、`renderServiceUnit()`、`renderProxyUnit()`、`renderSocketUnit()`、`renderInstall()`。 |
| `lib/host/store.js` | 选项持久化与校验：`DSH_HOME` 解析、`defaultOptions()`、`normalizeOptions()`、`normalizeEndpoint()`、`readOptions()/writeOptions()`、`publicUrlOf()`。 |
| `lib/host/exec.js` | `run(command, args)`（execFile 包装，30s 超时）与 `which()`。命令参数不做 shell 拼接。 |
| `scripts/fix-zod.sh` | 安装到 `/usr/local/libexec/dsh/fix-zod.sh`，作为 `ExecStartPre` 修复 DSH 0.3.0-rc.1 的 zod 依赖声明和 pnpm 链接。幂等。 |
| `scripts/icon.mjs` | 生成图标资源，`npm run icon`。 |
| `cordis.patch.yml` | 插件 patch 配置：`notify`、`autoExit`、`idleTimeoutSeconds`、`idleCheckIntervalSeconds` 默认值。 |
| `locale/en.json`、`locale/zh.json` | 插件元数据文案（设置页主要文案在 `client.js` 内的 `en`/`zh` 对象）。 |
| `details.md`、`docs/DETAIL*.md`、`README*.md` | 详细实现说明与用户文档。改行为时同步更新 `details.md` 和对应 README。 |

不要编辑 `.vscode/local-history/`，那是编辑器本地历史，已被 gitignore。

## 关键路径与运行时文件

- Harness home：`DSH_HOME`（若设置）否则 `~/.dsh`。
- 插件数据目录：`$DSH_HOME/data/systemd-service/`
  - `options.json`：页面保存的选项（先保存，安装时应用）。
  - `entry-url`：带登录 token 的入口 URL，权限 0600。
  - `host.log`：Host 激活/通道失败日志，超过 64KB 轮转。
  - `deepseek-harness.env`：用户环境变量文件，安装时仅在不存在时创建空文件，永不覆盖或删除。
- unit 目录：`/usr/local/lib/systemd/system`（system）或 `/usr/local/lib/systemd/user`（user）。
- 生成文件：
  - `deepseek-harness.socket`：每个监听地址一个 `ListenStream=`，`Accept=no`，`Service=deepseek-harness-proxyd.service`，`WantedBy=sockets.target`。
  - `deepseek-harness-proxyd.service`：`systemd-socket-proxyd 127.0.0.1:<internalPort>`，`BindsTo=deepseek-harness.service`。
  - `deepseek-harness.service`：`Type=notify`，`NotifyAccess=all`，读取 `/etc/default/deepseek-harness`（可选）和用户 env 文件，`ExecStartPre=fix-zod.sh`，`ExecStart=deepseek-harness-launch`，无 `[Install]`（不可 enable，只能按需启动）。
  - `/usr/local/libexec/dsh/deepseek-harness-launch`：POSIX sh 启动脚本，设置已固化在其中；顶部 `# dsh-systemd-options: <json>` 是 `effectiveOptions()` 读取生效配置的来源。
  - `/usr/local/libexec/dsh/fix-zod.sh`：每次安装从 `scripts/fix-zod.sh` 复制。
- 旧版本 unit 名称 `dsh-web.socket`、`dsh-web-proxyd.service`、`dsh-web.service` 等会在安装/卸载时清理（`retireLegacy`）。

## Host RPC 协议

- 通道常量：`CHANNEL = '/dsh-systemd'`。
- 请求：`POST`，JSON `{ rpcId, method, payload }`。
- 响应：`{ type: 'server-response', rpcId, result: { ok: true, value } | { ok: false, error: { code, message, details } } }`。
- 支持的 `method`（`SystemdRuntime.handle`）：
  - `status`
  - `save-options`
  - `install`
  - `uninstall`
  - `control`，payload `{ target: 'socket' | 'service', action }`
- 客户端只调用上述方法；新增方法需同时改 `runtime.handle` 和 `client.js`。

## 选项模型（`InstallOptions`）

字段与默认值见 `store.js` 的 `defaultOptions()`：

- `scope`: `'system' | 'user'`
- `listen`: 字符串数组，`host:port` 或绝对 unix socket 路径，至少一个
- `internalPort`: `dsh web` 绑定的回环端口，默认 8890，必须与所有监听端口不同
- `trustedHosts`: 数组，生成 `--trusted-host`
- `guest`: 是否启用 `/guest` 免 token 入口
- `autoExit`: 是否空闲退出
- `idleTimeoutSeconds`: 30–86400，默认 60
- `workdir`: 服务工作目录

注意区分：
- `options` = 页面保存的配置；`applied` = 已安装 unit/launcher 中实际生效的配置；`pending` = 保存后尚未重新安装。
- `status()` 返回 `platform`、`process`、`idle`、`install`、`socket`、`proxy`、`service`、`options`、`applied`、`pending`、`publicUrl`、`guest`、`entry`、`installPaths`、`log`。
- `inspectInstall()` 检查两个作用域，必需文件齐全才算 installed；env 文件仅展示，不影响完整性。

## 认证与入口

- 每个 `dsh web` 进程都会生成新的登录 token；签名 Cookie 的密钥持久，默认 30 天。
- 插件监听 `webserver/entry-url` 收集带 token 的入口 URL，并写入 `entry-url`；重载后会主动 emit 再收集一次。
- 开启 `guest` 时，插件自行创建 owner Peer 并注册 `AuthenticationProvider`，`GET /guest` 发放 HttpOnly、SameSite=Lax 的 `dsh-guest-entry` Cookie 后相对重定向到 `./`；不依赖 launch token。Cookie 每进程一份，服务重启后需重新访问 `/guest`。
- `/guest` 是匿名路由，但 WebServer 仍会拒绝跨站和外部 authority。生产暴露时需自行在反向代理层保护。
- 匿名探活端点：`GET/HEAD /dsh-systemd/ready` 返回 `{ok:true, ready:true}`，`Cache-Control: no-store`；用于服务重启后的页面轮询。
- 所有新增的匿名路由都要显式设置 `auth: 'anonymous'` 且避免返回敏感状态。

## 行为约定与坑

- `systemctl` 用 `execFile` 直接调用，禁止 shell 拼接；scope 为 user 时加 `--user`，并处理 `XDG_RUNTIME_DIR`、删除 `INVOCATION_ID`。
- `install()` 会先检查 root、端口冲突、能否找到 dsh 入口和 `systemd-socket-proxyd`；写入文件后 `daemon-reload` 并 `enable` socket。安装进程本身是服务时不会 `try-restart` 自己。
- 服务 unit 没有 `[Install]`；只能 enable socket，不要 enable service/proxy。
- `autoExit` 逻辑只在当前进程是 systemd 服务时启用：定期检查 `hasLiveClient()`（typertGateway）和 `isBusy()`（agents.list 中存在 running），空闲超过阈值就 `systemd-notify --stopping` 后 SIGTERM 自己，5 秒后兜底 `systemctl stop`。
- `trackActivity()` 监听 `agent/status`、`agent/created`、`agent/disposed`、`session/event`、`tool/result`、`subagent/start`、`subagent/end` 等事件刷新活动时间。
- 就绪通过 `systemd-notify --ready` 报告；等待 webServer 最长 45s，收集入口 URL 最长 8s。若插件被禁用，服务会等到 `TimeoutStartSec`。
- `renderContext()` 会固化 `PATH`、`DSH_HOME`、`HOME`、`NODE_PATH`、dsh 入口、proxyd 路径和 `DSH_SYSTEMD_*` 环境变量；修改这些需同步检查 `units.js` 的转义函数（shellQuote、systemdEnvironment）。
- 修改 `scripts/fix-zod.sh` 后，重新安装才会更新已部署副本。
- `client.js` 是手写 React（`h = React.createElement`），没有构建步骤；保持浏览器 bundle 可直接加载，不要引入裸 import。
- 改用户可见文案时同时更新 `client.js` 中的 `en`/`zh`，以及需要时的 `locale/*.json`。
- 改配置字段时同步：`store.js` 默认值/归一化、`runtime.js` 的 `sameSettings` 和 `status`、`units.js` 渲染、`client.js` 表单、`details.md` 与 README。
- 改 unit 名称或路径时同步 `units.js` 常量、`LEGACY_NAMES`、文档。

## 开发与验证

仓库没有测试套件，也没有 lint/typecheck 脚本。最小验证：

```bash
# 语法检查（与 CI 一致）
git ls-files -z '*.js' | xargs -0 -r -n1 node --check
# 检查打包内容
npm pack --dry-run
# 如改脚本
bash -n scripts/fix-zod.sh
```

涉及真实 systemd 的改动，需在 Linux 上以 root 安装后验证：`systemctl status deepseek-harness.socket deepseek-harness-proxyd.service deepseek-harness.service`、`journalctl -u deepseek-harness`、访问 `/guest` 与 `/dsh-systemd/ready`。纯 JS 改动至少通过上面的语法检查和打包检查。

## 提交约定

- 当前主分支为 `master`，远程 `origin` 指向 GitHub 仓库。
- 只提交本次任务相关改动；不要提交 `.vscode/`、日志、`node_modules/`。
- 不执行 `git push`，除非用户明确要求。
- **再次强调：每个任务结束前必须完成一次 `git commit`。**
