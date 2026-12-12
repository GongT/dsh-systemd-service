# @local/dsh-systemd-service

Runs this `dsh web` as a **socket-activated, `Type=notify` systemd service** and
manages it from **Settings → Systemd service**.

Everything systemd-facing is a command: units are written as files, `systemctl`
performs each unit operation, and `systemd-notify` carries readiness, status and
the idle stop. No `libsystemd` binding is loaded into the Node process.

## What it installs

For the chosen scope (`/usr/local/lib/systemd/system` or
`/usr/local/lib/systemd/user`) it writes four files:

| File | Location | Role |
|---|---|---|
| `dsh-web.socket` | `/usr/local/lib/systemd/{system,user}` | One `ListenStream=` per endpoint — `host:port` or an absolute unix socket path; `Accept=no`, `Service=dsh-web-proxyd.service`, `WantedBy=sockets.target` |
| `dsh-web-proxyd.service` | same | `systemd-socket-proxyd` forwarding those endpoints to `127.0.0.1:<dsh port>`; `BindsTo=dsh-web.service` so it lives exactly as long as the backend |
| `dsh-web.service` | same | `Type=notify`, `NotifyAccess=all`, `EnvironmentFile=~/.dsh/data/systemd-service/dsh-web.env`, `ExecStart=/usr/local/libexec/dsh/dsh-web-launch`; no `[Install]` section, so it can never be enabled and runs only on demand |
| `dsh-web-launch` | `/usr/local/libexec/dsh` | POSIX `sh` launcher that turns the environment file into `dsh web` arguments |
| `dsh-web.env` | `~/.dsh/data/systemd-service` | Every install setting, read by the service through `EnvironmentFile=` |
| `options.json` | `~/.dsh/data/systemd-service` | Settings remembered by the page, applied on the next install |

`dsh web` cannot consume an inherited listening descriptor, so the public
endpoints belong to the socket unit and systemd's own
[`systemd-socket-proxyd`](https://www.freedesktop.org/software/systemd/man/systemd-socket-proxyd.html)
carries them to the loopback port `dsh web` binds. Because the proxy is
`BindsTo=` the backend, an idle exit takes the proxy down too, while the
still-enabled socket keeps the endpoints and starts the whole chain again on
the next connection.

## Settings

**Save settings** remembers values in
`$DSH_HOME/data/systemd-service/options.json`; **Install service** applies them
to the units and the environment file. The status card always shows what the
installed units carry, so the page says when saved settings still wait for a
reinstall. The values are:

- **Scope** — system or user units.
- **Listen addresses** — at least one, each `host:port` or an absolute unix
  socket path; all of them belong to the socket unit.
- **dsh port** — the loopback port `dsh web` binds; the proxy forwards into it.
  It must differ from every listen port.
- **Trusted hosts** — one authority per line, turned into repeated
  `--trusted-host` flags by the launcher. Add the host name a proxy or front end
  presents when it is not loopback.
- **Stop when idle** and **idle timeout** — no browser client and no running
  Agent for that long stops the service and its proxy; the socket stays enabled
  and restarts both on the next request.
- **Working directory** — `WorkingDirectory=` of the service.

They reach the service as `DSH_SYSTEMD_*` entries in `dsh-web.env`
(`SCOPE`, `LISTEN`, `INTERNAL_PORT`, `PUBLIC_URL`, `TRUSTED_HOSTS`, `AUTO_EXIT`,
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
- Both unit directories are root-owned, so **installing needs root for either
  scope**; only starting a user unit does not.
- `systemd-socket-proxyd` must exist (it ships with systemd).
- The service and proxy units have no `[Install]` section: they cannot be
  enabled and run only per connection. Enable the socket instead.
- A unix-socket-only setup advertises no URL; reach it through whatever front
  end owns that socket, and list that front end's authority under trusted hosts
  when it is not loopback.
- Readiness is reported by this plugin. Disabling the bundle leaves the service
  waiting for a notification until `TimeoutStartSec`.
- The service always boots the `web` profile (`dsh web`).
- A session that is not the service can still install and control it; that is
  what "not the service" means on the page.

## Uninstall

Use **Uninstall** on the page: it stops and disables both units, removes the four
generated files and reloads systemd. Removing the bundle alone leaves the units
in place.
