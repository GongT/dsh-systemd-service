# @gongt/dsh-systemd-service

[English](README.md) | 中文

把当前 `dsh web` 作为 systemd 服务运行，并在应用内管理。

## 系统要求

- Linux + systemd。显然不支持 Windows、macOS。
- 安装需要 root，用户级作用域也一样；启动用户级 unit 则不需要。
- 服务始终运行 `web` profile。

## 安装

```bash
dsh plugin --profile web add @gongt/dsh-systemd-service
```

## 使用

1. 打开 **设置 → Systemd 服务**。
2. 选择监听地址（至少一个 `127.0.0.1:8888` 这样的地址，或 unix socket 的绝对路径）、dsh 端口、工作目录，以及需要的开关。
3. 点击 **安装服务**，再点 **套接字 → 启动**。
4. 打开 **当前状态** 里显示的地址；也可以直接点「登录链接」那一行，把这个浏览器登录进去。
5. 在该地址上收藏 `/guest`（需开启 **免 token 入口**），下次就不必再找登录令牌。

套接字负责守住地址；服务在第一个连接到达时才启动，没人使用时自行退出，因此后台不会常驻进程。

## 日常操作

- **保存设置** 记住参数，**安装服务** 把参数写入 unit 和启动脚本。
- **卸载** 删除生成的 unit 和辅助文件；用户自己的 `deepseek-harness.env` 会保留。
- **当前状态** 显示当前窗口是否为该服务、套接字与服务的运行状态、要打开的地址，以及最近的操作。

## 环境变量

需要向 Harness 进程传入环境变量时，编辑
`~/.dsh/data/systemd-service/deepseek-harness.env`（每行一个 `KEY=value`）。
安装时只在文件不存在时创建空文件，已有内容不会被修改；卸载时也会保留。系统级默认值可以写入
`/etc/default/deepseek-harness`，同名的变量以每安装实例的环境文件为准。修改后重启服务生效。

## 公开访问

默认监听 `127.0.0.1`，即仅允许本机访问，这和原本的 `dsh web` 一致。打开 `http://127.0.0.1:8888/guest` 即可访问，无需寻找 token。

需要局域网访问，可以修改监听地址为 `0.0.0.0:8888`，注意安全风险！

如需公网访问，务必在反向代理或防火墙上做好安全控制，将 `/guest` 保护起来。（例如 https + Basic Auth）

```nginx
# Nginx 配置示例
server {
    listen 443 ssl;
    server_name dsh.example.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

	location /guest {
		proxy_pass http://127.0.0.1:8888/guest;
		auth_basic "Restricted";
		auth_basic_user_file /path/to/.htpasswd;
		break;
	}

    location / {
		# websocket
		proxy_http_version 1.1;
		proxy_set_header Upgrade $http_upgrade;
		proxy_set_header Connection "upgrade";

		# headers
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

		# upstream
        proxy_pass http://127.0.0.1:8888;
		break;
    }
}
```

## 更多

实现方式、文件位置、设置项对照与安全说明见 [details.md](https://github.com/GongT/dsh-systemd-service/blob/master/details.md)
