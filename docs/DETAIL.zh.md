# 通过 systemd 运行 Deepseek Harness

**本插件仅用于Linux，且依赖 systemd**。安装功能需要以 root 权限启动 Harness。

- 监听多个 TCP 端口与 unix socket
- 使用 systemd 激活服务
- 无客户端且 Agent 未工作时自动退出（暂不支持自动化任务）
- 无需 token 即可直接打开
