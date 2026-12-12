# @local/dsh-systemd-service

Runs this `dsh web` as a **socket-activated, `Type=notify` systemd service** and
manages it from **Settings → Systemd service**.

Everything systemd-facing is a command: units are written as files, `systemctl`
performs each unit operation, and `systemd-notify` carries readiness, status and
the idle stop. No `libsystemd` binding is loaded into the Node process.

## What it installs

For the chosen scope (`/usr/local/lib/systemd/system` or
`/usr/local/lib/systemd/user`) it writes four files:

| File | Role |
|---|---|
| `dsh-web.service` | `Type=notify`, `NotifyAccess=all`, `EnvironmentFile=<dir>/dsh-web.env`, `ExecStart=<dir>/dsh-web-launch`; no `[Install]` section, so it can never be enabled and runs only on demand |
| `dsh-web.socket` | `ListenStream=<host>:<port>`, `Accept=no`, `Service=dsh-web.service`, `WantedBy=sockets.target` |
| `dsh-web.env` | Every install setting, read by the service through `EnvironmentFile=` |
| `dsh-web-launch` | POSIX `sh` launcher that turns the environment file into `dsh web` arguments |

The launcher is what makes socket activation work for an application that
cannot consume an inherited descriptor: when systemd hands the service the
public socket (`LISTEN_FDS`), the launcher starts `dsh web --port 0` on a private
port and the plugin wraps the inherited descriptor and relays it to that port.
Started without the socket, the launcher binds the public port directly.

## Settings

**Save settings** remembers values in
`$DSH_HOME/data/systemd-service/options.json`; **Install service** applies them
to the units and the environment file. The status card always shows what the
installed units carry, so the page says when saved settings still wait for a
reinstall. The values are:

- **Scope** — system or user units.
- **Bind address** and **port** — the address the socket listens on and the
  address `dsh web` binds.
- **Trusted hosts** — one authority per line, turned into repeated
  `--trusted-host` flags by the launcher.
- **Stop when idle** and **idle timeout** — no browser client and no running
  Agent for that long stops the service; the socket stays enabled and restarts
  it on the next request.
- **Working directory** — `WorkingDirectory=` of the service.

They reach the service as `DSH_SYSTEMD_*` entries in `dsh-web.env`
(`SCOPE`, `PORT`, `HOST`, `PUBLIC_URL`, `TRUSTED_HOSTS`, `SOCKET`, `AUTO_EXIT`,
`IDLE_TIMEOUT`, `WORKDIR`, `PROFILE`, `ENTRY`, `NODE`) beside `DSH_HOME`,
`NODE_PATH`, `PATH` and `HOME`.

## Controls

The page reports whether the current process is the service, whether the socket
is enabled and active, which port it listens on and which URL it serves, and
offers start, stop and restart for both units, plus enable and disable for the
socket. Starting the socket also opens one connection to it, so systemd
activates the service immediately instead of waiting for the first real browser
request. Stopping or restarting while this
process *is* the service asks for a second click and then waits for the service
to answer again.

## Requirements and limitations

- Linux with systemd. `/usr/local/lib/systemd/{system,user}` must be on the unit
  load path (it is on stock systemd builds, including Fedora and Debian).
- System-scope installs need root; start `dsh` as root or choose the user scope.
- The service unit has no `[Install]` section: `systemctl enable dsh-web.service`
  fails by design. Enable the socket instead; the service starts per connection.
- Readiness is reported by this plugin. Disabling the bundle leaves the service
  waiting for a notification until `TimeoutStartSec`.
- The service always boots the `web` profile (`dsh web`).
- A session that is not the service can still install and control it; that is
  what "not the service" means on the page.

## Uninstall

Use **Uninstall** on the page: it stops and disables both units, removes the four
generated files and reloads systemd. Removing the bundle alone leaves the units
in place.
