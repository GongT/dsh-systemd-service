/**
 * Host half of the systemd integration.
 *
 * It never links libsystemd: readiness, status and the idle notice all travel
 * through `systemd-notify`, and every unit operation is one `systemctl`
 * invocation. The public endpoints belong to `deepseek-harness.socket`, whose descriptor
 * `deepseek-harness-proxyd` (systemd's own socket-to-TCP forwarder) relays into the
 * loopback port `dsh web` binds, so this process never owns a public socket.
 */
import { randomBytes } from 'node:crypto'
import { appendFile, chmod, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import net from 'node:net'
import path from 'node:path'

import { run, which } from './exec.js'
import { dshHome, normalizeOptions, publicUrlOf, readOptions, supportDir, writeOptions } from './store.js'
import {
  ENV_NAME, LAUNCH_NAME, PROXYD_CANDIDATES, PROXY_NAME, SERVICE_NAME, SOCKET_NAME, UNIT_DIRS, filesFor, renderInstall,
} from './units.js'

/** Cookie that carries a token-free guest session. */
const GUEST_COOKIE = 'dsh-guest-entry'
/** Lifetime of that cookie, in seconds. */
const GUEST_COOKIE_MAX_AGE = 30 * 24 * 60 * 60
/** Unauthenticated readiness probe polled by the page while the service restarts. */
export const READY_PATH = '/dsh-systemd/ready'

/**
 * Read one cookie out of the carrier's headers.
 * @param {Headers|Record<string, string|string[]|undefined>} headers request headers.
 * @param {string} name cookie name.
 * @returns {string|undefined} the value, when present.
 */
function readCookie(headers, name) {
  const raw = headers instanceof Headers ? headers.get('cookie') : (headers?.cookie ?? headers?.Cookie)
  if (typeof raw !== 'string') return undefined
  for (const part of raw.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim()
  }
  return undefined
}

/** Units and files of the first release, retired on the next install. */
const LEGACY_NAMES = ['dsh-web.socket', 'dsh-web-proxyd.service', 'dsh-web.service', 'dsh-web.env', 'dsh-web-launch']

/** Logical RPC channel this plugin claims on the browser transport. */
export const CHANNEL = '/dsh-systemd'

const SCOPES = ['system', 'user']

/** @param {string|undefined} value @returns {number} */
function toNumber(value, fallback) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/** Parse `systemctl show` output into an object. */
function parseShow(text) {
  const result = {}
  for (const line of text.split('\n')) {
    const index = line.indexOf('=')
    if (index <= 0) continue
    result[line.slice(0, index)] = line.slice(index + 1)
  }
  return result
}

/** @param {unknown} error @returns {{ok: false, error: {code: string, message: string, details: object}}} */
function failure(code, message, details = {}) {
  return { ok: false, error: { code, message, details } }
}

/**
 * Read the launch token out of a signed entry URL.
 * @param {string} url entry URL published by the token plugin.
 * @returns {string|null} the token, or null when the URL carries none.
 */
function readLaunchToken(url) {
  try {
    return new URL(url).searchParams.get('token')
  } catch {
    return null
  }
}

/**
 * The base the current request speaks. Only the token is taken from what the
 * providers publish for it; the redirect stays relative.
 * @param {import('node:http').IncomingMessage} request incoming request.
 * @returns {string|null} scheme and Host of the request, or null without one.
 */
function baseFromRequest(request) {
  const host = typeof request?.headers?.host === 'string' ? request.headers.host.trim() : ''
  if (host === '') return null
  return `${request.socket?.encrypted === true ? 'https' : 'http'}://${host}`
}

/** @returns {Promise<string|null>} the socket proxy binary of this systemd build. */
async function resolveProxyd() {
  for (const candidate of PROXYD_CANDIDATES) {
    try {
      if ((await stat(candidate)).isFile()) return candidate
    } catch {
      /* try the next one */
    }
  }
  return which('systemd-socket-proxyd')
}

/** @returns {boolean} whether the installed units already carry these settings. */
function sameSettings(stored, effective) {
  return stored.scope === effective.scope
    && stored.listen.join(',') === effective.listen.join(',')
    && stored.internalPort === effective.internalPort
    && stored.autoExit === effective.autoExit
    && stored.idleTimeoutSeconds === effective.idleTimeoutSeconds
    && stored.workdir === effective.workdir
    && stored.trustedHosts.join(',') === effective.trustedHosts.join(',')
}

export class SystemdRuntime {
  /**
   * @param {import('@deepseek-ai/cordis').Context} ctx Host plugin context.
   * @param {object} config patch configuration.
   */
  constructor(ctx, config) {
    this.ctx = ctx
    this.config = config ?? {}
    this.startedAt = Date.now()
    this.lastActivity = Date.now()
    this.idleTimer = null
    this.exiting = false
    this.readySent = false
    this.entryUrl = null
    this.entryLabel = null
    this.entryToken = null
    this.guestActive = false
    this.guestSecret = null
    this.channel = 'none'
    this.systemctlPath = null
    this.notifyPath = null
    this.log = []
    this.bootState = {
      invocationId: process.env.INVOCATION_ID ?? null,
      notifySocket: process.env.NOTIFY_SOCKET ?? null,
      scope: process.env.DSH_SYSTEMD_SCOPE === 'user'
        ? 'user'
        : process.env.DSH_SYSTEMD_SCOPE === 'system' ? 'system' : null,
      listenFds: toNumber(process.env.LISTEN_FDS, 0),
      cgroupUnit: null,
    }
  }

  /**
   * Append one activation line to the support log. The page cannot describe a
   * failure that keeps the page itself from reaching the Host, so this file is
   * the one place to look when the channel never appears.
   * @param {string} line what happened.
   */
  async logEvent(line) {
    try {
      const file = path.join(supportDir(), 'host.log')
      await mkdir(path.dirname(file), { recursive: true })
      try {
        if ((await stat(file)).size > 64 * 1024) await rename(file, `${file}.1`)
      } catch {
        /* no log yet */
      }
      await appendFile(file, `${new Date().toISOString()} ${line}\n`)
    } catch {
      /* logging never breaks activation */
    }
  }

  /**
   * Record which transport serves the browser channel.
   * @param {'none'|'own-route'|'failed'} state current channel state.
   */
  setChannel(state) {
    this.channel = state
  }

  /** Note one activity tick and record a line for the status page. */
  note(message) {
    this.lastActivity = Date.now()
    if (typeof message === 'string' && message !== '') {
      this.log.unshift(`${new Date().toISOString()} ${message}`)
      if (this.log.length > 60) this.log.length = 60
    }
  }

  /** Resolve tools, wire activity tracking, then announce readiness. */
  async start() {
    this.systemctlPath = await which('systemctl')
    this.notifyPath = await which('systemd-notify')
    await this.readCgroup()
    this.trackActivity()
    this.trackEntryUrl()
    this.startIdleWatch()
    this.registerGuestRoute()
    this.registerReadyRoute()
    try {
      await this.becomeReady()
    } catch (error) {
      this.note(`readiness failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /** Release every resource this plugin owns. */
  dispose() {
    if (this.idleTimer !== null) clearInterval(this.idleTimer)
    this.idleTimer = null
  }

  /** Read the cgroup of this process so the page can name the owning unit. */
  async readCgroup() {
    try {
      const cgroup = await readFile('/proc/self/cgroup', 'utf8')
      const match = /\/[^\n]*?([\w@.-]+\.service)/.exec(cgroup)
      if (match) this.bootState.cgroupUnit = match[1]
    } catch {
      /* not Linux */
    }
  }

  /**
   * Capture the signed entry URL WebApp publishes. The token plugin appends its
   * launch token to it, which is the only way a browser signs in, and the token
   * is regenerated per process — so remember it instead of making the reader dig
   * through the journal.
   */
  trackEntryUrl() {
    try {
      this.ctx.on('webserver/entry-url', (baseUrl, entries) => {
        // Read after the whole emit: the token listener may run after this one.
        setImmediate(() => {
          const list = Array.isArray(entries) ? entries : []
          const usable = list.filter(entry => entry !== null && typeof entry === 'object'
            && typeof entry.url === 'string' && entry.url !== '')
          // Another plugin may contribute a plain entry before the token
          // provider does, so a token-carrying entry always wins and an
          // already-captured link is never downgraded.
          const tokenEntry = usable.find(entry => readLaunchToken(entry.url) !== null)
          const chosen = tokenEntry ?? usable[0]
          if (chosen === undefined) return
          if (this.entryToken !== null && tokenEntry === undefined) return
          this.entryUrl = chosen.url
          this.entryToken = readLaunchToken(chosen.url)
          this.entryLabel = typeof chosen.label === 'string' ? chosen.label : null
          this.note(this.entryToken === null ? 'entry url without a token' : 'captured the login link')
          void this.persistEntryUrl(chosen.url)
        })
      })
    } catch {
      /* composition without WebApp */
    }
  }

  /**
   * Keep the login link readable from a shell as well as from the page.
   * @param {string} url signed entry URL carrying the launch token.
   */
  async persistEntryUrl(url) {
    try {
      const file = path.join(supportDir(), 'entry-url')
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(`${file}.tmp`, `${url}\n`, { mode: 0o600 })
      await chmod(`${file}.tmp`, 0o600)
      await rename(`${file}.tmp`, file)
    } catch (error) {
      this.note(`could not store the login link: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * Serve an unauthenticated `/guest` that redirects to the signed login link.
   * WebServer admits it anonymously, so no Cookie or token is needed, while
   * Connection's source checks still refuse cross-site and foreign authorities.
   */
  registerGuestRoute() {
    // A guest session of our own: the route hands out a cookie and this plugin
    // verifies it, so the entry never depends on the launch token or on another
    // plugin's entry-url contribution.
    this.ctx.inject(['connection', 'connection.authentication'], (scope) => {
      scope.effect(() => {
        let disposed = false
        let release = () => {}
        void readOptions().then((options) => {
          if (disposed || options.guest !== true) return
          try {
            const secret = randomBytes(24).toString('base64url')
            const peer = scope.connection.createPeer({
              principal: { kind: 'owner' },
              interactions: 'answer',
            })
            const unregister = scope['connection.authentication'].register({
              authenticate(request) {
                return readCookie(request.headers, GUEST_COOKIE) === secret ? peer : undefined
              },
            })
            this.guestSecret = secret
            release = () => {
              this.guestSecret = null
              try { unregister() } catch { /* already gone */ }
              try { peer.dispose() } catch { /* already gone */ }
            }
            this.note('guest session provider registered')
            void this.logEvent('guest session provider registered')
          } catch (error) {
            const reason = error instanceof Error ? error.message : String(error)
            this.note(`guest session provider failed: ${reason}`)
            void this.logEvent(`guest session provider failed: ${reason}`)
          }
        })
        return () => {
          disposed = true
          release()
        }
      }, 'systemd-service: guest session')
    })

    this.ctx.inject(['webServer'], (scope) => {
      scope.effect(() => {
        let remove = () => {}
        let disposed = false
        void readOptions().then((options) => {
          if (disposed || options.guest === false) return
          try {
            remove = scope.webServer.register({
              kind: 'exact',
              path: '/guest',
              auth: 'anonymous',
              handler: (request, response) => this.serveGuest(request, response),
            })
            this.guestActive = true
            this.note('serving /guest')
            void this.logEvent('registered /guest')
          } catch (error) {
            const reason = error instanceof Error ? error.message : String(error)
            this.note(`could not serve /guest: ${reason}`)
            void this.logEvent(`could not serve /guest: ${reason}`)
          }
        })
        return () => {
          disposed = true
          this.guestActive = false
          remove()
        }
      }, 'systemd-service: guest entry')
    })
  }

  /**
   * Serve the unauthenticated readiness probe. Any answer means a live Harness
   * process is serving this address again, which is exactly what the page
   * waits for after a restart. It carries no state and needs no credentials.
   */
  registerReadyRoute() {
    this.ctx.inject(['webServer'], (scope) => {
      scope.effect(() => {
        let remove = () => {}
        try {
          remove = scope.webServer.register({
            kind: 'exact',
            path: READY_PATH,
            auth: 'anonymous',
            handler: (request, response) => this.serveReady(request, response),
          })
          this.note('serving readiness probe')
          void this.logEvent('registered readiness probe')
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error)
          this.note(`could not serve the readiness probe: ${reason}`)
          void this.logEvent(`could not serve the readiness probe: ${reason}`)
        }
        return () => remove()
      }, 'systemd-service: readiness probe')
    })
  }

  /**
   * Answer the readiness probe. Reaching this handler already proves the web
   * server and this plugin are up in the current process.
   * @param {import('node:http').IncomingMessage} request incoming request.
   * @param {import('node:http').ServerResponse} response response owned here.
   */
  serveReady(request, response) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' })
      response.end()
      return
    }
    response.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    })
    response.end(request.method === 'HEAD' ? undefined : JSON.stringify({ ok: true, ready: true }))
  }

  /**
   * Answer `/guest` with a redirect to the tokenized entry URL.
   * @param {import('node:http').IncomingMessage} request incoming request.
   * @param {import('node:http').ServerResponse} response response owned here.
   */
  async serveGuest(request, response) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' })
      response.end()
      return
    }
    if (this.guestSecret !== null) {
      // The plugin's own guest session: no launch token and no dependency on
      // which entry URLs other plugins publish.
      const cookie = [
        `${GUEST_COOKIE}=${this.guestSecret}`,
        'Path=/',
        `Max-Age=${GUEST_COOKIE_MAX_AGE}`,
        'HttpOnly',
        'SameSite=Lax',
        ...(request.socket?.encrypted === true ? ['Secure'] : []),
      ].join('; ')
      response.writeHead(302, {
        Location: './',
        'Set-Cookie': cookie,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      })
      response.end()
      return
    }
    if (this.entryToken === null) await this.ensureEntryUrl(5_000, baseFromRequest(request))
    const token = this.entryToken ?? (this.entryUrl === null ? null : readLaunchToken(this.entryUrl))
    if (token === null && this.entryUrl === null) {
      // No token provider showed up: this composition needs no launch token,
      // so send the visitor to the app instead of a dead-end error page.
      void this.logEvent('guest: no login link available, redirecting to the app root')
      response.writeHead(302, {
        Location: './',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      })
      response.end()
      return
    }
    // The listen address is not the address the browser used: a proxy, a unix
    // socket front end, or a LAN interface can all reach this Host. A relative
    // redirect keeps the request's own scheme, host and port, and the `.`
    // keeps a proxy's path prefix.
    // A relative target keeps the request's own scheme, host, port and path
    // prefix; an absolute entry URL would carry the configured listen address,
    // which is not necessarily the address the browser used.
    const location = token === null ? './' : `./?token=${encodeURIComponent(token)}`
    response.writeHead(302, {
      Location: location,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    })
    response.end()
  }

  /**
   * Stop, disable and delete the units of the first release so the renamed ones
   * do not fight them for the same ports.
   * @param {'system'|'user'} scope unit scope.
   * @param {string[]} log collected log lines.
   */
  async retireLegacy(scope, log) {
    const units = LEGACY_NAMES.filter(name => name.endsWith('.service') || name.endsWith('.socket'))
    for (const name of units) {
      const state = await this.unitState(scope, name)
      if (state.loadState === 'not-found') continue
      for (const action of ['stop', 'disable']) {
        const result = await this.systemctl(scope, [action, name])
        log.push(this.describeCommand([action, name], result))
      }
    }
    for (const dir of Object.values(UNIT_DIRS)) {
      for (const name of LEGACY_NAMES) {
        const file = path.join(dir, name)
        try {
          await rm(file, { force: true })
        } catch {
          /* nothing to remove */
        }
      }
    }
  }

  /** Count every durable signal of work as activity. */
  trackActivity() {
    const touch = () => { this.lastActivity = Date.now() }
    const events = [
      'agent/status',
      'agent/created',
      'agent/disposed',
      'session/event',
      'tool/result',
      'subagent/start',
      'subagent/end',
    ]
    for (const event of events) {
      try {
        this.ctx.on(event, touch)
      } catch {
        /* event not declared by this composition */
      }
    }
  }

  /** @returns {boolean} whether a browser page currently holds a live Remote client. */
  hasLiveClient() {
    const gateway = this.ctx.get('typertGateway')
    if (gateway === undefined || gateway === null) return false
    try {
      return gateway.hasLiveClient() === true
    } catch {
      return false
    }
  }

  /** @returns {boolean} whether any Agent is executing a turn right now. */
  isBusy() {
    const agents = this.ctx.get('agents')
    if (agents === undefined || agents === null) return false
    try {
      return agents.list().some(agent => agent?.status === 'running')
    } catch {
      return false
    }
  }

  /** @returns {boolean} whether this process is the systemd service it manages. */
  isServiceProcess() {
    return this.bootState.invocationId !== null || (this.bootState.cgroupUnit ?? '').endsWith(SERVICE_NAME)
  }

  /** Capture the login link once the web server is listening, then report READY=1. */
  async becomeReady() {
    if (await this.waitForWebServer(45_000)) await this.ensureEntryUrl(8_000)
    if (this.config.notify === false) return
    if (this.bootState.notifySocket === null) return
    const port = this.ctx.get('webServer')?.port
    await this.notify(['--ready', `--status=dsh web is ready on loopback:${port ?? '?'}`])
    this.readySent = true
    this.note('ready')
  }

  /**
   * Ask the composition for its entry URLs. Emitting the collection event is
   * exactly what WebApp does after readiness, so this also works after a plugin
   * reload, when no new readiness pass happens.
   */
  /**
   * Collect the entry URLs the composition publishes and pick the best one:
   * a URL that actually carries the launch token wins over a plain one, because
   * several plugins may contribute an entry and the token provider is only one
   * of them.
   * @returns {Promise<{url: string, token: string|null, label: string|null}|null>} best entry.
   */
  async findEntry(preferred) {
    const bases = []
    if (typeof preferred === 'string' && preferred !== '') bases.push(preferred)
    const advertised = String(process.env.DSH_SYSTEMD_PUBLIC_URL ?? '').trim()
    if (advertised !== '' && !bases.includes(advertised)) bases.push(advertised)
    try {
      const origin = this.ctx.get('webServer')?.getOrigin()
      if (typeof origin === 'string' && origin !== '' && !bases.includes(origin)) bases.push(origin)
    } catch {
      /* not bound yet */
    }
    let fallback = null
    let calls = 0
    for (const base of bases) {
      const entries = []
      calls += 1
      try {
        this.ctx.emit('webserver/entry-url', base, entries)
      } catch {
        continue
      }
      for (const entry of entries) {
        if (entry === null || typeof entry !== 'object') continue
        if (typeof entry.url !== 'string' || entry.url === '') continue
        const label = typeof entry.label === 'string' ? entry.label : null
        const token = readLaunchToken(entry.url)
        if (token !== null) return { url: entry.url, token, label }
        fallback ??= { url: entry.url, token: null, label }
      }
    }
    this.lastEntryProbe = { calls, bases: [...bases] }
    return fallback
  }

  /**
   * Look for a login link once and cache it.
   * @returns {Promise<boolean>} whether a token-carrying link is cached now.
   */
  async refreshEntryUrl(preferred) {
    if (this.entryToken !== null) return true
    const found = await this.findEntry(preferred)
    if (found === null) return false
    const upgraded = this.entryUrl === null || (found.token !== null && this.entryToken === null)
    this.entryUrl = found.url
    this.entryToken = found.token
    this.entryLabel = found.label
    if (upgraded) {
      this.note(found.token === null ? 'entry url without a token' : 'captured the login link')
      await this.persistEntryUrl(found.url)
    }
    return found.token !== null
  }

  /**
   * Wait for a token-carrying login link, which a provider may add only after it
   * loads. A plain entry is kept as a last resort so the visitor still reaches
   * the app, but the wait continues for a tokenized one.
   * @param {number} timeoutMs how long to keep trying.
   * @returns {Promise<boolean>} whether a token-carrying link is available.
   */
  async ensureEntryUrl(timeoutMs, preferred) {
    if (this.entryToken !== null) return true
    const deadline = Date.now() + timeoutMs
    for (;;) {
      if (await this.refreshEntryUrl(preferred)) return true
      if (Date.now() >= deadline) break
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    const probe = this.lastEntryProbe
    const detail = probe === undefined
      ? ''
      : ` (${probe.calls} collection call(s), bases ${probe.bases.join(' ') || '(none)'})`
    void this.logEvent(this.entryUrl === null
      ? `entry url: no candidate${detail}`
      : `guest: no token-carrying entry url, falling back to the plain one${detail}`)
    return false
  }

  /** Wait until the web server reports a bound origin. */
  async waitForWebServer(timeoutMs) {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const webServer = this.ctx.get('webServer')
      if (webServer !== undefined && webServer !== null) {
        try {
          webServer.getOrigin()
          return true
        } catch {
          /* still binding */
        }
      }
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    return false
  }

  /**
   * Run one `systemd-notify` invocation.
   * @param {string[]} args notify arguments.
   * @returns {Promise<boolean>} whether the notification was delivered.
   */
  async notify(args) {
    if (this.notifyPath === null) return false
    const result = await run(this.notifyPath, args, { env: process.env })
    if (!result.ok) this.note(`systemd-notify ${args.join(' ')} failed: ${result.stderr.trim() || result.failure}`)
    return result.ok
  }

  /** Start the idle watcher that stops a quiet socket-activated service. */
  startIdleWatch() {
    if (!this.isServiceProcess()) return
    if (this.config.autoExit === false) return
    if (process.env.DSH_SYSTEMD_AUTO_EXIT === '0') return
    const interval = Math.max(5, toNumber(this.config.idleCheckIntervalSeconds, 15)) * 1000
    this.idleTimer = setInterval(() => { void this.checkIdle() }, interval)
    if (typeof this.idleTimer.unref === 'function') this.idleTimer.unref()
  }

  /** @returns {number} configured quiet period in milliseconds. */
  idleTimeoutMs() {
    const fromEnv = toNumber(process.env.DSH_SYSTEMD_IDLE_TIMEOUT, Number.NaN)
    const seconds = Number.isFinite(fromEnv)
      ? fromEnv
      : toNumber(this.config.idleTimeoutSeconds, 60)
    return Math.max(30, seconds) * 1000
  }

  /** Stop the service once it has neither a client nor work. */
  async checkIdle() {
    if (this.exiting) return
    if (this.hasLiveClient() || this.isBusy()) {
      this.lastActivity = Date.now()
      return
    }
    if (Date.now() - this.lastActivity < this.idleTimeoutMs()) return
    this.exiting = true
    this.note('idle: no client and no running work, stopping the service')
    await this.notify(['--stopping', '--status=Idle: no client and no running work'])
    // A graceful SIGTERM lets the CLI dispose its tree; the service simply goes
    // inactive, and the still-enabled socket starts it again on the next request.
    try {
      process.kill(process.pid, 'SIGTERM')
    } catch {
      /* fall through to systemctl */
    }
    const timer = setTimeout(() => {
      if (this.systemctlPath === null) return
      const scope = this.bootState.scope ?? 'system'
      const child = spawn(
        this.systemctlPath,
        [...this.scopeArgs(scope), 'stop', SERVICE_NAME],
        { detached: true, stdio: 'ignore' },
      )
      child.on('error', () => { /* nothing left to try */ })
      child.unref()
    }, 5000)
    if (typeof timer.unref === 'function') timer.unref()
  }

  /** @returns {string[]} scope flags for `systemctl`. */
  scopeArgs(scope) {
    return scope === 'user' ? ['--user'] : []
  }

  /** Environment for one `systemctl` invocation. */
  commandEnv(scope) {
    const env = { ...process.env }
    if (scope === 'user') {
      if (env.XDG_RUNTIME_DIR === undefined && typeof process.getuid === 'function') {
        env.XDG_RUNTIME_DIR = `/run/user/${process.getuid()}`
      }
      delete env.INVOCATION_ID
    }
    return env
  }

  /**
   * Run one systemctl command.
   * @param {'system'|'user'} scope unit scope.
   * @param {string[]} args command arguments.
   */
  async systemctl(scope, args) {
    if (this.systemctlPath === null) {
      return { ok: false, code: 127, signal: null, stdout: '', stderr: '', failure: 'systemctl was not found on PATH' }
    }
    const result = await run(this.systemctlPath, [...this.scopeArgs(scope), ...args], {
      env: this.commandEnv(scope),
    })
    this.note(`systemctl ${scope === 'user' ? '--user ' : ''}${args.join(' ')} → ${result.ok ? 'ok' : `exit ${result.code}`}`)
    return result
  }

  /** @param {object} result one command result @returns {string} one readable line. */
  describeCommand(args, result) {
    const kind = result.ok ? 'ok' : `exit ${result.code}`
    const detail = (result.stderr || result.stdout).trim().split('\n').filter(Boolean).slice(-2).join(' | ')
    return `systemctl ${args.join(' ')} → ${kind}${detail === '' ? '' : `: ${detail}`}`
  }

  /** @returns {Promise<object>} one unit's state as reported by systemd. */
  async unitState(scope, name) {
    const result = await this.systemctl(scope, [
      'show', name, '--property=Id,LoadState,ActiveState,SubState,UnitFileState,MainPID,ExecMainStatus,Result',
    ])
    if (!result.ok) {
      return { name, error: (result.stderr || result.failure || '').trim() || 'systemctl failed', loadState: 'unknown' }
    }
    const parsed = parseShow(result.stdout)
    return {
      name,
      loadState: parsed.LoadState ?? 'unknown',
      activeState: parsed.ActiveState ?? 'unknown',
      subState: parsed.SubState ?? 'unknown',
      unitFileState: parsed.UnitFileState ?? 'unknown',
      mainPid: toNumber(parsed.MainPID, 0),
      execMainStatus: toNumber(parsed.ExecMainStatus, 0),
      result: parsed.Result ?? '',
    }
  }

  /** @returns {Promise<{installed: boolean, scope: string|null, dir: string, files: object[], missing: string[]}>} */
  async inspectInstall(preferredScope) {
    const order = preferredScope === 'user' ? ['user', 'system'] : ['system', 'user']
    const records = []
    for (const scope of order) {
      const files = filesFor(scope)
      const entries = []
      for (const [role, target, required = true] of [
        ['service', files.service], ['proxy', files.proxy], ['socket', files.socket],
        // The environment file is user-owned; it is shown but never decides
        // whether the generated installation is complete.
        ['environment', files.env, false], ['launcher', files.launch], ['fixZod', files.fixZod],
      ]) {
        let exists = false
        try {
          exists = (await stat(target)).isFile()
        } catch {
          exists = false
        }
        entries.push({ role, path: target, exists, required })
      }
      const required = entries.filter(entry => entry.required)
      const present = required.filter(entry => entry.exists).length
      records.push({
        installed: present === required.length,
        partial: present > 0 && present < required.length,
        scope,
        dir: files.dir,
        files: entries,
        missing: required.filter(entry => !entry.exists).map(entry => entry.role),
      })
    }
    return records.find(record => record.installed)
      ?? records.find(record => record.partial)
      ?? {
        installed: false,
        partial: false,
        scope: null,
        dir: filesFor(order[0]).dir,
        files: [],
        missing: [],
      }
  }

  /** @returns {object} the effective settings, read from the installed launcher when present. */
  async effectiveOptions(install, stored) {
    if (!install.installed) return stored
    const files = filesFor(install.scope)
    try {
      const text = await readFile(files.launch, 'utf8')
      const match = /^# dsh-systemd-options: (.+)$/m.exec(text)
      if (match === null) return stored
      return normalizeOptions(JSON.parse(match[1]), stored)
    } catch {
      return stored
    }
  }

  /** Aggregate everything the settings page shows. */
  async status() {
    const stored = await readOptions()
    const install = await this.inspectInstall(stored.scope)
    const effective = await this.effectiveOptions(install, stored)
    const queryScope = install.scope ?? effective.scope
    const socket = await this.unitState(queryScope, SOCKET_NAME)
    const proxy = await this.unitState(queryScope, PROXY_NAME)
    const service = await this.unitState(queryScope, SERVICE_NAME)
    const idleMs = Date.now() - this.lastActivity
    // Outside the service the watcher is off, so report the configured window
    // instead of this process's own (unused) timer value.
    const timeoutMs = this.isServiceProcess()
      ? this.idleTimeoutMs()
      : Math.max(30, stored.idleTimeoutSeconds) * 1000
    return {
      platform: {
        runtime: process.platform,
        systemd: process.platform === 'linux' && this.systemctlPath !== null,
        systemctl: this.systemctlPath,
        systemdNotify: this.notifyPath,
        generate: await this.systemdVersion(),
      },
      process: {
        pid: process.pid,
        startedAt: this.startedAt,
        isService: this.isServiceProcess(),
        invocationId: this.bootState.invocationId,
        notifySocket: this.bootState.notifySocket,
        cgroupUnit: this.bootState.cgroupUnit,
        scope: this.bootState.scope,
        listenFds: this.bootState.listenFds,
        readySent: this.readySent,
        channel: this.channel,
        webPort: this.ctx.get('webServer')?.port ?? null,
      },
      idle: {
        enabled: this.idleTimer !== null,
        autoExit: this.config.autoExit !== false && process.env.DSH_SYSTEMD_AUTO_EXIT !== '0',
        timeoutSeconds: Math.round(timeoutMs / 1000),
        idleSeconds: Math.round(idleMs / 1000),
        hasClient: this.hasLiveClient(),
        busy: this.isBusy(),
        exitIn: Math.max(0, Math.round((timeoutMs - idleMs) / 1000)),
      },
      install,
      socket,
      proxy,
      service,
      // `options` is what the user remembered; `applied` is what the installed
      // units actually carry. The form edits the former, the status card the latter.
      options: stored,
      applied: effective,
      pending: install.installed ? !sameSettings(stored, effective) : false,
      publicUrl: publicUrlOf(effective.listen),
      guest: { active: this.guestActive, path: '/guest', session: this.guestSecret !== null },
      entry: {
        url: this.entryUrl,
        token: this.entryToken,
        label: this.entryLabel,
        file: path.join(supportDir(), 'entry-url'),
      },
      installPaths: {
        system: filesFor('system'),
        user: filesFor('user'),
        service: SERVICE_NAME,
        proxy: PROXY_NAME,
        socket: SOCKET_NAME,
        environment: ENV_NAME,
        launcher: LAUNCH_NAME,
      },
      log: this.log.slice(0, 20),
    }
  }

  /** @returns {Promise<string|null>} `systemctl --version` first line. */
  async systemdVersion() {
    if (this.systemctlPath === null) return null
    const result = await run(this.systemctlPath, ['--version'], { env: process.env })
    if (!result.ok) return null
    return result.stdout.split('\n')[0] || null
  }

  /**
   * Resolve the executable pair that starts this Harness.
   * @returns {Promise<{node: string|null, entry: string|null, source: string}>} launcher parts.
   */
  async resolveLauncher() {
    const argv1 = process.argv[1]
    if (typeof argv1 === 'string' && argv1.endsWith('.js') && path.isAbsolute(argv1)) {
      // Only trust an entry that really is the dsh CLI package, so a harness
      // started some other way never records an unrelated script.
      try {
        const manifest = JSON.parse(await readFile(path.join(path.dirname(argv1), '..', 'package.json'), 'utf8'))
        if (manifest?.name === '@deepseek-ai/dsh') {
          return { node: process.execPath, entry: argv1, source: 'host-process' }
        }
      } catch {
        /* fall through to PATH */
      }
    }
    const shim = await which('dsh', [path.dirname(process.execPath)])
    if (shim !== null) return { node: null, entry: shim, source: 'path' }
    return { node: null, entry: null, source: 'missing' }
  }

  /** Build the render inputs shared by every generated file. */
  async renderContext(options) {
    const launcher = await this.resolveLauncher()
    const standard = ['/usr/local/sbin', '/usr/local/bin', '/usr/sbin', '/usr/bin', '/sbin', '/bin']
    // A service has no shell to expand `~` and no stable working directory, so
    // only absolute directories survive into the unit environment.
    const candidates = [
      path.dirname(process.execPath),
      ...String(process.env.PATH ?? '').split(path.delimiter).filter(Boolean),
      ...standard,
    ].filter(entry => path.isAbsolute(entry) && !entry.startsWith('~'))
    const pathEnv = [...new Set(candidates)].join(path.delimiter)
    return {
      options,
      node: launcher.node,
      entry: launcher.entry,
      proxyd: await resolveProxyd(),
      dshHome: dshHome(),
      profile: process.env.DSH_PROFILE ?? 'web',
      nodePath: String(process.env.NODE_PATH ?? ''),
      pathEnv,
      installedAt: new Date().toISOString(),
      launcherSource: launcher.source,
    }
  }

  /**
   * Write every unit, enable the socket, and reload systemd.
   * @param {unknown} raw options from the browser.
   */
  async install(raw) {
    const stored = await readOptions()
    const options = normalizeOptions(raw, stored)
    // Both unit directories are root-owned: even a user-scope install writes
    // /usr/local/lib/systemd/user. Only starting the user unit needs no root.
    if (typeof process.getuid === 'function' && process.getuid() !== 0) {
      return failure('systemd/needs-root', 'Installing units into /usr/local/lib/systemd requires root, for the user scope as well.')
    }
    const clashing = options.listen.filter((entry) => {
      if (entry.includes('/')) return false
      return Number(entry.slice(entry.lastIndexOf(':') + 1)) === options.internalPort
    })
    if (clashing.length > 0) {
      return failure(
        'systemd/port-conflict',
        `The dsh port ${options.internalPort} is also a listen address (${clashing.join(', ')}); the proxy needs its own loopback port.`,
      )
    }
    const context = await this.renderContext(options)
    if (context.entry === null) {
      return failure('systemd/no-command', 'Could not locate the dsh executable to start; install dsh on PATH and retry.')
    }
    if (context.proxyd === null) {
      return failure('systemd/no-proxy', 'Could not locate systemd-socket-proxyd; install the systemd package and retry.')
    }
    const files = filesFor(options.scope)
    const log = []
    await this.retireLegacy(options.scope, log)
    try {
      for (const file of renderInstall(context)) {
        await mkdir(path.dirname(file.path), { recursive: true })
        if (file.createOnly === true) {
          // The environment file belongs to the user: create it empty once and
          // never replace existing content.
          try {
            await writeFile(file.path, '', { mode: file.mode, flag: 'wx' })
            log.push(`created ${file.path}`)
          } catch (error) {
            if (error?.code === 'EEXIST' && (await stat(file.path)).isFile()) {
              log.push(`kept existing ${file.path}`)
            } else {
              throw error
            }
          }
          continue
        }
        if (file.mode === 0o755) {
          await writeFile(`${file.path}.tmp`, file.contents, { mode: 0o755 })
          await chmod(`${file.path}.tmp`, 0o755)
          await rename(`${file.path}.tmp`, file.path)
        } else {
          await writeFile(file.path, file.contents, { mode: file.mode })
        }
        log.push(`wrote ${file.path}`)
      }
    } catch (error) {
      return failure('systemd/write-failed', `Could not write the unit files: ${error instanceof Error ? error.message : String(error)}`, { log })
    }
    await writeOptions(options)
    const reload = await this.systemctl(options.scope, ['daemon-reload'])
    log.push(this.describeCommand(['daemon-reload'], reload))
    if (!reload.ok) {
      return failure('systemd/command-failed', `Units were written, but systemd could not reload them: ${(reload.stderr || reload.failure || '').trim()}`, { log })
    }
    // Only the socket is enableable: the proxy and the service run on demand.
    const toggled = await this.systemctl(options.scope, ['enable', SOCKET_NAME])
    log.push(this.describeCommand(['enable', SOCKET_NAME], toggled))
    if (!toggled.ok) {
      return failure('systemd/command-failed', `Units were written, but \`systemctl enable ${SOCKET_NAME}\` failed: ${(toggled.stderr || toggled.failure || '').trim()}`, { log })
    }
    if (!this.isServiceProcess()) {
      const restart = await this.systemctl(options.scope, ['try-restart', SERVICE_NAME])
      log.push(this.describeCommand(['try-restart', SERVICE_NAME], restart))
    }
    if (this.isServiceProcess()) {
      log.push('This dsh is the service itself; the new units take effect on the next start.')
    }
    const warnings = []
    if (context.launcherSource === 'path') {
      warnings.push('The launcher is the dsh shim found on PATH; it resolves its own Node runtime.')
    }
    if (context.nodePath === '') {
      warnings.push('NODE_PATH was empty in this process; the service inherits only NODE_PATH from PATH resolution.')
    }
    return { ok: true, value: { status: await this.status(), log, warnings, restartRequired: true } }
  }

  /**
   * Stop, disable and remove every generated file.
   * @param {unknown} raw scope selector.
   */
  async uninstall(raw) {
    const input = raw !== null && typeof raw === 'object' ? raw : {}
    const requested = input.scope === 'user' || input.scope === 'system' ? input.scope : null
    const install = await this.inspectInstall(requested ?? (await readOptions()).scope)
    if (install.scope === null) {
      return failure('systemd/not-installed', 'No generated unit files were found to remove.')
    }
    const scope = install.scope
    const log = []
    for (const unit of [SOCKET_NAME, PROXY_NAME, SERVICE_NAME]) {
      const stopped = await this.systemctl(scope, ['stop', unit])
      log.push(this.describeCommand(['stop', unit], stopped))
    }
    // Only the socket carries an [Install] section; the service is started on
    // demand by the socket or explicitly, never enabled.
    const disabled = await this.systemctl(scope, ['disable', SOCKET_NAME])
    log.push(this.describeCommand(['disable', SOCKET_NAME], disabled))
    const failed = []
    for (const file of install.files) {
      if (file.role === 'environment') {
        log.push(`kept user-owned ${file.path}`)
        continue
      }
      try {
        await rm(file.path, { force: true })
        log.push(`removed ${file.path}`)
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        failed.push(`${file.path}: ${reason}`)
        log.push(`could not remove ${file.path}: ${reason}`)
      }
    }
    await this.retireLegacy(scope, log)
    const reload = await this.systemctl(scope, ['daemon-reload'])
    log.push(this.describeCommand(['daemon-reload'], reload))
    if (failed.length > 0) {
      return failure('systemd/remove-failed', `Some generated files could not be removed: ${failed.join('; ')}`, { log })
    }
    if (!reload.ok) {
      return failure('systemd/command-failed', `Files were removed, but systemd could not reload: ${(reload.stderr || reload.failure || '').trim()}`, { log })
    }
    return { ok: true, value: { status: await this.status(), log, warnings: [], restartRequired: false } }
  }

  /**
   * Map one install action onto the socket and service units.
   * @param {'socket'|'service'} target unit to act on.
   * @param {'start'|'stop'|'restart'|'enable'|'disable'} action requested operation.
   */
  async control(target, action) {
    const stored = await readOptions()
    const install = await this.inspectInstall(stored.scope)
    const scope = install.scope ?? stored.scope
    const options = await this.effectiveOptions(install, stored)
    const log = []
    if (install.scope === null) {
      return failure('systemd/not-installed', 'Install the service before controlling its units.')
    }
    const socketState = await this.unitState(scope, SOCKET_NAME)
    const socketActive = socketState.activeState === 'active'
    if (target === 'socket') {
      const verbs = {
        start: ['start', SOCKET_NAME],
        stop: ['stop', SOCKET_NAME],
        restart: ['restart', SOCKET_NAME],
        enable: ['enable', SOCKET_NAME],
        disable: ['disable', SOCKET_NAME],
      }
      const command = verbs[action]
      if (command === undefined) return failure('systemd/bad-action', `Unsupported socket action ${JSON.stringify(action)}.`)
      const result = await this.systemctl(scope, command)
      log.push(this.describeCommand(command, result))
      if (!result.ok) return failure('systemd/command-failed', `${log[log.length - 1]}`, { log })
      if (action === 'start') log.push(...await this.wake(scope, options))
      if ((action === 'stop' || action === 'disable') && socketActive) {
        const stopped = await this.systemctl(scope, ['stop', SERVICE_NAME])
        log.push(this.describeCommand(['stop', SERVICE_NAME], stopped))
      }
      return { ok: true, value: { status: await this.status(), log, warnings: [] } }
    }
    const plans = {
      start: socketActive
        ? async () => []
        : async () => {
            const result = await this.systemctl(scope, ['start', SERVICE_NAME])
            return [{ args: ['start', SERVICE_NAME], result }]
          },
      stop: async () => {
        const result = await this.systemctl(scope, ['stop', SERVICE_NAME])
        return [{ args: ['stop', SERVICE_NAME], result }]
      },
      restart: async () => {
        // Stopping the backend also stops the proxy (BindsTo); the wake below
        // makes the still-active socket start the whole chain again.
        const stopped = await this.systemctl(scope, ['stop', SERVICE_NAME])
        const outcomes = [{ args: ['stop', SERVICE_NAME], result: stopped }]
        if ((await this.unitState(scope, SOCKET_NAME)).activeState === 'active') return outcomes
        const started = await this.systemctl(scope, ['start', SERVICE_NAME])
        outcomes.push({ args: ['start', SERVICE_NAME], result: started })
        return outcomes
      },
    }
    const plan = plans[action]
    if (plan === undefined) return failure('systemd/bad-action', `Unsupported service action ${JSON.stringify(action)}.`)
    for (const { args, result } of await plan()) {
      log.push(this.describeCommand(args, result))
      if (!result.ok) return failure('systemd/command-failed', log[log.length - 1], { log })
    }
    if (action === 'start' || action === 'restart') log.push(...await this.wake(scope, options))
    return { ok: true, value: { status: await this.status(), log, warnings: [] } }
  }

  /**
   * Open one connection on the socket so systemd activates the service now.
   * @param {'system'|'user'} scope unit scope.
   * @param {{listen: string[]}} options effective settings.
   * @returns {Promise<string[]>} log lines.
   */
  async wake(scope, options) {
    const endpoints = options.listen ?? []
    const tcp = endpoints.find(entry => !entry.includes('/'))
    const endpoint = tcp ?? endpoints[0]
    const lines = []
    if (endpoint === undefined) return ['no listen address to wake']
    const connected = await new Promise((resolve) => {
      const socket = endpoint.includes('/')
        ? net.connect({ path: endpoint })
        : (() => {
            const index = endpoint.lastIndexOf(':')
            const host = endpoint.slice(0, index).replace(/^\[(.*)\]$/, '$1')
            return net.connect({ host, port: Number(endpoint.slice(index + 1)) })
          })()
      const finish = (value) => {
        socket.destroy()
        resolve(value)
      }
      socket.setTimeout(2000, () => finish(false))
      socket.once('connect', () => finish(true))
      socket.once('error', () => finish(false))
    })
    lines.push(connected
      ? `connected to ${endpoint} to activate the service`
      : `could not connect to ${endpoint}; start the socket and open it instead`)
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const state = await this.unitState(scope, SERVICE_NAME)
      if (state.activeState === 'active') {
        lines.push(`${SERVICE_NAME} is active (pid ${state.mainPid})`)
        return lines
      }
      await new Promise(resolve => setTimeout(resolve, 500))
    }
    lines.push(`${SERVICE_NAME} did not become active; see the service journal`)
    return lines
  }

  /** Persist options without touching any unit. */
  async saveOptions(raw) {
    const stored = await readOptions()
    const options = normalizeOptions(raw, stored)
    await writeOptions(options)
    return { ok: true, value: { status: await this.status(), log: ['settings saved'], warnings: [] } }
  }

  /**
   * Dispatch one RPC endpoint.
   * @param {string} endpoint channel-relative endpoint.
   * @param {unknown} payload decoded JSON payload.
   * @returns {Promise<object>} RPC result.
   */
  async handle(endpoint, payload) {
    this.note(`rpc ${endpoint}`)
    try {
      switch (endpoint) {
        case 'status':
          return { ok: true, value: await this.status() }
        case 'save-options':
          return await this.saveOptions(payload)
        case 'install':
          return await this.install(payload)
        case 'uninstall':
          return await this.uninstall(payload)
        case 'control': {
          const input = payload !== null && typeof payload === 'object' ? payload : {}
          return await this.control(input.target, input.action)
        }
        default:
          return failure('systemd/unknown-endpoint', `Unknown endpoint ${JSON.stringify(endpoint)}.`)
      }
    } catch (error) {
      return failure(
        'systemd/failed',
        error instanceof Error ? error.message : String(error),
        { stack: error instanceof Error ? error.stack : undefined },
      )
    }
  }
}
