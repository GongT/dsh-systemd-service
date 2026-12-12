/**
 * Host half of the systemd integration.
 *
 * It never links libsystemd: readiness, status and the idle notice all travel
 * through `systemd-notify`, and every unit operation is one `systemctl`
 * invocation. Socket activation is bridged in process because `dsh web` cannot
 * consume an inherited listening descriptor: the plugin wraps the descriptor
 * systemd handed this process and relays it to the private port `dsh web` bound.
 */
import { chmod, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import net from 'node:net'
import path from 'node:path'

import { run, which } from './exec.js'
import { dshHome, normalizeOptions, readOptions, writeOptions } from './store.js'
import {
  ENV_NAME, LAUNCH_NAME, SERVICE_NAME, SOCKET_NAME, filesFor, renderInstall,
} from './units.js'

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

/** @returns {string} a host usable in a URL. */
function formatUrlHost(host) {
  return host.includes(':') ? `[${host}]` : host
}

/** @returns {boolean} whether the installed units already carry these settings. */
function sameSettings(stored, effective) {
  return stored.scope === effective.scope
    && stored.port === effective.port
    && stored.host === effective.host
    && stored.autoExit === effective.autoExit
    && stored.idleTimeoutSeconds === effective.idleTimeoutSeconds
    && stored.socketActivation === effective.socketActivation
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
    this.relay = null
    this.relayInfo = null
    this.idleTimer = null
    this.exiting = false
    this.readySent = false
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
    try {
      await this.becomeReady()
    } catch (error) {
      this.note(`readiness failed: ${error instanceof Error ? error.message : String(error)}`)
    }
    this.startIdleWatch()
  }

  /** Release every resource this plugin owns. */
  dispose() {
    if (this.idleTimer !== null) clearInterval(this.idleTimer)
    this.idleTimer = null
    if (this.relay !== null) {
      try {
        this.relay.close()
      } catch {
        /* already closed */
      }
      this.relay = null
    }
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

  /** Establish the socket relay (when activated by the socket) and send READY=1. */
  async becomeReady() {
    const wantsNotify = this.config.notify !== false
    const activated = this.bootState.listenFds > 0
      && toNumber(process.env.LISTEN_PID, 0) === process.pid
    if (activated) await this.startRelay()
    if (!wantsNotify || this.bootState.notifySocket === null) return
    await this.waitForWebServer(45_000)
    const status = this.relayInfo === null
      ? 'dsh web is ready'
      : `dsh web is ready behind socket activation on port ${this.relayInfo.publicPort}`
    await this.notify(['--ready', `--status=${status}`])
    this.readySent = true
    this.note(status)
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

  /** Wrap the inherited listening descriptor and relay it to the private port. */
  async startRelay() {
    const webServer = this.ctx.get('webServer')
    if (webServer === undefined || webServer === null) {
      this.note('socket activation ignored: no web server in this composition')
      return
    }
    if (!(await this.waitForWebServer(45_000))) {
      this.note('socket activation: the web server never reported a bound port')
      return
    }
    const target = webServer.port
    const publicPort = toNumber(process.env.DSH_SYSTEMD_PORT, target)
    const server = net.createServer((socket) => {
      const upstream = net.connect({ host: '127.0.0.1', port: target })
      socket.on('error', () => { upstream.destroy() })
      upstream.on('error', () => { socket.destroy() })
      socket.pipe(upstream).pipe(socket)
      upstream.on('close', () => { socket.destroy() })
    })
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen({ fd: 3 }, () => {
        server.removeListener('error', reject)
        resolve()
      })
    }).catch((error) => {
      this.note(`socket activation relay failed: ${error instanceof Error ? error.message : String(error)}`)
    })
    if (!server.listening) return
    server.on('error', (error) => {
      this.note(`relay error: ${error instanceof Error ? error.message : String(error)}`)
    })
    this.relay = server
    this.relayInfo = { publicPort, targetPort: target }
    // The descriptor is owned by the server now; stop advertising it to children.
    delete process.env.LISTEN_FDS
    delete process.env.LISTEN_PID
    delete process.env.LISTEN_FDNAMES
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
      : toNumber(this.config.idleTimeoutSeconds, 600)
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
      for (const [role, target] of [
        ['service', files.service], ['socket', files.socket], ['environment', files.env], ['launcher', files.launch],
      ]) {
        let exists = false
        try {
          exists = (await stat(target)).isFile()
        } catch {
          exists = false
        }
        entries.push({ role, path: target, exists })
      }
      // The socket unit is optional: `socketActivation: false` installs a
      // service that binds the public port itself.
      const required = entries.filter(entry => entry.role !== 'socket')
      const present = required.filter(entry => entry.exists).length
      const socketInstalled = entries.some(entry => entry.role === 'socket' && entry.exists)
      records.push({
        installed: present === required.length,
        partial: present > 0 && present < required.length,
        socketInstalled,
        scope,
        dir: files.dir,
        files: entries,
        missing: entries.filter(entry => !entry.exists).map(entry => entry.role),
      })
    }
    return records.find(record => record.installed)
      ?? records.find(record => record.partial)
      ?? {
        installed: false,
        partial: false,
        socketInstalled: false,
        scope: null,
        dir: filesFor(order[0]).dir,
        files: [],
        missing: [],
      }
  }

  /** @returns {object} the effective settings, read from the installed environment file when present. */
  async effectiveOptions(install, stored) {
    if (!install.installed) return stored
    const files = filesFor(install.scope)
    try {
      const text = await readFile(files.env, 'utf8')
      const values = {}
      for (const line of text.split('\n')) {
        const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
        if (match === null) continue
        values[match[1]] = match[2].replace(/^"(.*)"$/s, '$1').replace(/\\(["\\])/g, '$1')
      }
      const raw = {
        scope: values.DSH_SYSTEMD_SCOPE,
        port: values.DSH_SYSTEMD_PORT,
        host: values.DSH_SYSTEMD_HOST,
        trustedHosts: values.DSH_SYSTEMD_TRUSTED_HOSTS,
        autoExit: values.DSH_SYSTEMD_AUTO_EXIT === '1',
        idleTimeoutSeconds: values.DSH_SYSTEMD_IDLE_TIMEOUT,
        socketActivation: values.DSH_SYSTEMD_SOCKET !== '0',
        workdir: values.DSH_SYSTEMD_WORKDIR,
      }
      return { ...normalizeOptions(raw, stored), installedValues: values }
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
        relay: this.relayInfo,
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
      service,
      // `options` is what the user remembered; `applied` is what the installed
      // units actually carry. The form edits the former, the status card the latter.
      options: stored,
      applied: effective,
      pending: install.installed ? !sameSettings(stored, effective) : false,
      publicUrl: `http://${formatUrlHost(effective.host)}:${effective.port}`,
      installPaths: {
        system: filesFor('system'),
        user: filesFor('user'),
        service: SERVICE_NAME,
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
    if (options.scope === 'system' && typeof process.getuid === 'function' && process.getuid() !== 0) {
      return failure('systemd/needs-root', 'Installing system units requires root; choose the user scope or run dsh as root.')
    }
    const context = await this.renderContext(options)
    if (context.entry === null) {
      return failure('systemd/no-command', 'Could not locate the dsh executable to start; install dsh on PATH and retry.')
    }
    const files = filesFor(options.scope)
    const log = []
    try {
      await mkdir(files.dir, { recursive: true })
      for (const file of renderInstall(context)) {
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
    // The socket unit is always installed; `socketActivation` only decides
    // whether it is enabled to start the service on demand.
    const stateAction = options.socketActivation ? 'enable' : 'disable'
    const toggled = await this.systemctl(options.scope, [stateAction, SOCKET_NAME])
    log.push(this.describeCommand([stateAction, SOCKET_NAME], toggled))
    if (!toggled.ok) {
      return failure('systemd/command-failed', `Units were written, but \`systemctl ${stateAction} ${SOCKET_NAME}\` failed: ${(toggled.stderr || toggled.failure || '').trim()}`, { log })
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
    for (const [unit, order] of [[SERVICE_NAME, ['stop', 'disable']], [SOCKET_NAME, ['stop', 'disable']]]) {
      for (const action of order) {
        const result = await this.systemctl(scope, [action, unit])
        log.push(this.describeCommand([action, unit], result))
      }
    }
    const failed = []
    for (const file of install.files) {
      try {
        await rm(file.path, { force: true })
        log.push(`removed ${file.path}`)
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        failed.push(`${file.path}: ${reason}`)
        log.push(`could not remove ${file.path}: ${reason}`)
      }
    }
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
      if (action === 'start' && options.socketActivation) {
        const woken = await this.wake(scope, options)
        log.push(...woken)
      }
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
        const stopped = await this.systemctl(scope, ['stop', SERVICE_NAME])
        const outcomes = [{ args: ['stop', SERVICE_NAME], result: stopped }]
        if (options.socketActivation && (await this.unitState(scope, SOCKET_NAME)).activeState === 'active') {
          return outcomes
        }
        const started = await this.systemctl(scope, ['start', SERVICE_NAME])
        outcomes.push({ args: ['start', SERVICE_NAME], result: started })
        return outcomes
      },
      enable: async () => {
        const result = await this.systemctl(scope, ['enable', SERVICE_NAME])
        return [{ args: ['enable', SERVICE_NAME], result }]
      },
      disable: async () => {
        const result = await this.systemctl(scope, ['disable', SERVICE_NAME])
        return [{ args: ['disable', SERVICE_NAME], result }]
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
   * @param {{host: string, port: number}} options effective settings.
   * @returns {Promise<string[]>} log lines.
   */
  async wake(scope, options) {
    const host = options.host === '0.0.0.0' || options.host === '::' ? '127.0.0.1' : options.host
    const lines = []
    const connected = await new Promise((resolve) => {
      const socket = net.connect({ host, port: options.port })
      const finish = (value) => {
        socket.destroy()
        resolve(value)
      }
      socket.setTimeout(2000, () => finish(false))
      socket.once('connect', () => finish(true))
      socket.once('error', () => finish(false))
    })
    lines.push(connected
      ? `connected to ${host}:${options.port} to activate the service`
      : `could not connect to ${host}:${options.port}; start the socket and open the URL instead`)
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
