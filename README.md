# @gongt/dsh-systemd-service

English | [中文](README.zh.md)

Run the current `dsh web` instance as a systemd service and manage it from the app.

## System requirements

- Linux with systemd. Windows and macOS are obviously not supported.
- Installation requires root, even for user scope. Starting a user unit does not.
- The service always runs the `web` profile.

## Installation

```bash
dsh plugin --profile web add @gongt/dsh-systemd-service
```

## Usage

1. Open **Settings → Systemd Service**.
2. Select the listen address (at least one address in `127.0.0.1:8888` format or an absolute Unix socket path), dsh port, working directory, and the required switches.
3. Click **Install Service**, then **Socket → Start**.
4. Open the address shown under **Current State**, or click the **Login Link** row to log this browser in.
5. Bookmark `/guest` at that address (with **Token-free Entry** enabled) so you do not need to find the login token again later.

The socket keeps the address available. The service starts when the first connection arrives and exits when it is no longer in use, so no process remains running continuously in the background.

## Daily operations

- **Save Settings** remembers the parameters; **Install Service** writes the parameters to the units and launcher.
- **Uninstall** removes the generated units and supporting files; the user-owned `deepseek-harness.env` is kept.
- **Current State** shows whether the current window belongs to the service, the status of the socket and service, the address to open, and recent operations.

## Environment variables

To pass environment variables to the Harness process, edit
`~/.dsh/data/systemd-service/deepseek-harness.env` (one `KEY=value` per line).
The installer creates this file empty and leaves existing content untouched;
uninstalling also keeps it. System-wide defaults may be placed in
`/etc/default/deepseek-harness`; the per-installation file takes precedence.
Restart the service after changing either file.

## Public access

By default, it listens on `127.0.0.1`, allowing access only from the local machine, just like the original `dsh web`. You can open `http://127.0.0.1:8888/guest` directly without finding the token.

For LAN access, change the listen address to `0.0.0.0:8888`, but be aware of the security risks.

For public access, make sure the reverse proxy or firewall provides adequate security controls and protect `/guest`, for example with HTTPS and Basic Auth.

```nginx
# Nginx configuration example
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

## More

See [details.md](https://github.com/GongT/dsh-systemd-service/blob/master/details.md) for implementation details, file locations, settings reference, and security notes.
