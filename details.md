# Implementation details

Reference for `@gongt/dsh-systemd-service`. User-facing usage lives in
[README.md](README.md).

## What it installs

For the chosen scope (`/usr/local/lib/systemd/system` or
`/usr/local/lib/systemd/user`) it writes three units and three supporting files:

| File | Location | Role |
|---|---|---|
| `deepseek-harness.socket` | `/usr/local/lib/systemd/{system,user}` | One `ListenStream=` per endpoint — `host:port` or an absolute unix socket path; `Accept=no`, `Service=deepseek-harness-proxyd.service`, `WantedBy=sockets.target` |
| `deepseek-harness-proxyd.service` | same | `systemd-socket-proxyd` forwarding those endpoints to `127.0.0.1:<dsh port>`; `BindsTo=deepseek-harness.service` so it lives exactly as long as the backend |
| `deepseek-harness.service` | same | `Type=notify`, `NotifyAccess=all`, `EnvironmentFile=-/etc/default/deepseek-harness` and `EnvironmentFile=~/.dsh/data/systemd-service/deepseek-harness.env`, `ExecStartPre=/usr/local/libexec/dsh/fix-zod.sh`, `ExecStart=/usr/local/libexec/dsh/deepseek-harness-launch`; no `[Install]` section, so it can never be enabled and runs only on demand |
| `deepseek-harness-launch` | `/usr/local/libexec/dsh` | POSIX `sh` launcher with the install settings baked in; it turns them into `dsh web` arguments |
| `fix-zod.sh` | `/usr/local/libexec/dsh` | Copied from `scripts/fix-zod.sh` on every install; runs as `ExecStartPre=` to repair the pnpm `zod` links before `dsh web` starts |
| `deepseek-harness.env` | `~/.dsh/data/systemd-service` | User-owned environment variables for the Harness process; created empty on install, and existing content is left untouched |
| `options.json` | `~/.dsh/data/systemd-service` | Settings remembered by the page, applied on the next install |
| `entry-url` | `~/.dsh/data/systemd-service` | The signed login link of the running process, mode 0600 |

Installing also retires the units of the first release (`dsh-web.*`), so a
renamed installation never fights the old ones for the same ports.

## How the chain works

`dsh web` cannot consume an inherited listening descriptor, so the public
endpoints belong to the socket unit and systemd's own
[`systemd-socket-proxyd`](https://www.freedesktop.org/software/systemd/man/systemd-socket-proxyd.html)
carries them to the loopback port `dsh web` binds. Because the proxy is
`BindsTo=` the backend, an idle exit takes the proxy down too, while the
still-enabled socket keeps the endpoints and starts the whole chain again on the
next connection.

Everything systemd-facing is a command: units are written as files, `systemctl`
performs each unit operation, and `systemd-notify` carries readiness, status and
the idle stop. No `libsystemd` binding is loaded into the Node process.

## Settings reference

**Save settings** remembers values in
`$DSH_HOME/data/systemd-service/options.json`; **Install service** applies them
to the units and the launcher. The status card always shows what the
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
- **Token-free entry** — serve `GET /guest` as an anonymous redirect to the
  signed login link.
- **Working directory** — `WorkingDirectory=` of the service.

The launcher carries these settings itself and passes the listen-independent
ones to the Harness process as `DSH_SYSTEMD_*` environment variables
(`SCOPE`, `PUBLIC_URL`, `AUTO_EXIT`, `IDLE_TIMEOUT`). `DSH_HOME`, `PATH`,
`HOME` and, when non-empty, `NODE_PATH` are generated as `Environment=` defaults
in the service unit.

## Environment variables

`deepseek-harness.env` is for variables the user wants the Harness process to
receive, not for install settings. The installer creates it empty when it does
not exist and never overwrites or deletes it afterward. The service reads, in
increasing order of precedence:

1. `Environment=` defaults generated in the unit (`DSH_HOME`, `PATH`, `HOME`,
   `NODE_PATH`);
2. `EnvironmentFile=-/etc/default/deepseek-harness` — optional system-wide
   defaults, ignored when the file is absent;
3. `EnvironmentFile=~/.dsh/data/systemd-service/deepseek-harness.env` — the
   user-owned per-installation file.

Use the standard `KEY=value` format, with one assignment per line.

## Controls

The page reports whether the current process is the service, whether the socket
is enabled and active, which port it listens on and which URL it serves, and
offers start, stop and restart for both units, plus enable and disable for the
socket. Starting the socket also opens one connection to it, so systemd
activates the service immediately instead of waiting for the first real browser
request. Stopping or restarting while this process *is* the service asks for a
second click and then waits for the service to answer again: it delays 2
seconds, then polls the anonymous `GET /dsh-systemd/ready` endpoint once per
second. That endpoint returns `{"ok":true,"ready":true}` with
`Cache-Control: no-store` and needs no Cookie or token. The first successful
answer comes from the restarted process (the poll itself activates the socket
when needed), and the page then navigates to `/guest` to obtain a fresh guest
session.

## Token-free entry and the login token

Every `dsh web` process mints a fresh login token (`randomBytes` in
`@deepseek-ai/dsh-host-authentication-token`), and only that token — or the
Cookie obtained with it — authenticates a browser. The token cannot be
configured or disabled. The signing secret behind the Cookie is durable, so a
signed-in browser keeps working across restarts for `cookieMaxAgeDays` (30 by
default) as long as the authority stays the same.

The plugin collects the signed entry URL from the `webserver/entry-url`
listeners and stores it in `entry-url` (0600) for shell use. It also emits that
event itself after a plugin reload, when no readiness pass happens. The page
builds its login link and its `/guest` link from the address the page was
actually opened on, not from the configured listen address: behind a proxy, a
unix socket front end, or a LAN interface those differ, and only the browser
knows the address that works.

With **Token-free entry** on, the plugin runs a guest session of its own: it
creates an owner Peer, registers an `AuthenticationProvider` for a cookie it
generates per process, and an anonymous `GET /guest` hands that cookie out and
redirects to a relative `./`. Nothing here depends on the launch token or on any
other plugin's entry URL, so a browser that reaches `/guest` is signed in for 30
days regardless of which providers publish what.

`/guest` removes the token requirement for anyone who can already reach a listen
address; WebServer still refuses other authorities and `sec-fetch-site:
cross-site` requests, so a foreign page cannot use it, but a local user or
process can. Turn it off if the service is reachable from a network you do not
trust. The cookie is per process: after a restart, revisit `/guest`.

When the guest session cannot register, `/guest` falls back to the signed entry
URL the token provider publishes, taking only its `token` value and redirecting
relatively.

The login link comes from the `webserver/entry-url` collection, which DSH 0.3
publishes; the guest session uses the `connection.authentication` registry from
the same release. `engines.dsh` therefore requires **0.3.0-rc.1 or newer**, and
DSH refuses to install or activate the bundle on 0.2.x instead of running it with
a broken entry.

The unauthenticated "Connect to this Host" page is rendered by the Remote
Connection feature and offers no extension point, so `/guest` is the supported
way to avoid the manual token entry.

## When the page cannot reach the Host

The settings page talks to this plugin over one prefix route on the WebServer
(`/dsh-systemd`), registered by the Host half itself — it does not go through the
Connection RPC registry, so a boot-time or reload-time miss there cannot leave
the page with a bare HTTP 405. Registration retries for about 18 seconds, which
covers a sibling instance that still holds the path while it unloads.

Every activation step is appended to `~/.dsh/data/systemd-service/host.log`, and
the page's **Channel** row reports `registered`, `waiting` or
`registration failed`. If it does not say `registered`, that file names the
reason.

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

Use **Uninstall** on the page: it stops and disables the units, removes every
generated file and reloads systemd. Removing the bundle alone leaves the units in
place.
