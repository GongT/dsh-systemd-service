# Execute Deepseek Harness with systemd

**This plugin is only for Linux and depends on systemd**. The installation feature requires starting Harness with root privileges.

- Listens on multiple TCP ports and unix socket
- Using systemd socket activation
- Automatically exits when no client and Agent is not working (automation tasks not supported yet)
- Can be opened directly without token
