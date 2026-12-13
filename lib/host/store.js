/** Durable install options, remembered even before the units exist. */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

/** Resolve the Harness home the same way the CLI does. */
export function dshHome() {
  const configured = process.env.DSH_HOME
  if (typeof configured === 'string' && configured.trim() !== '') return configured.trim()
  return path.join(homedir(), '.dsh')
}

/** Directory under the Harness home that holds this plugin's own files. */
export function supportDir() {
  return path.join(dshHome(), 'data', 'systemd-service')
}

function stateFile() {
  return path.join(supportDir(), 'options.json')
}

/**
 * @typedef {object} InstallOptions
 * @property {'system'|'user'} scope unit scope.
 * @property {string[]} listen public endpoints the socket unit listens on:
 *   `host:port` for TCP and an absolute path for a unix socket. At least one.
 * @property {number} internalPort loopback port `dsh web` binds; the proxy forwards into it.
 * @property {string[]} trustedHosts extra authorities the browser-trust fence accepts.
 * @property {boolean} guest serve an anonymous `/guest` redirect to the signed login link.
 * @property {boolean} autoExit stop the service when no client and no work remain.
 * @property {number} idleTimeoutSeconds quiet period before that stop.
 * @property {string} workdir WorkingDirectory of the service.
 */

/**
 * Normalize one listen entry.
 * @param {unknown} value candidate endpoint.
 * @returns {string|null} `host:port`, an absolute unix path, or null when unusable.
 */
export function normalizeEndpoint(value) {
  const entry = String(value ?? '').trim()
  if (entry === '') return null
  if (entry.includes('/')) {
    return entry.startsWith('/') && !/\s/.test(entry) ? entry : null
  }
  if (/^\d{1,5}$/.test(entry)) {
    const port = Number(entry)
    return port >= 1 && port <= 65535 ? `127.0.0.1:${port}` : null
  }
  const match = /^(\[[0-9a-fA-F:.]+\]|[^\s:[\]/]+):(\d{1,5})$/.exec(entry)
  if (match === null) return null
  const port = Number(match[2])
  if (port < 1 || port > 65535) return null
  return `${match[1]}:${port}`
}

/** @returns {InstallOptions} built-in defaults. */
export function defaultOptions() {
  return {
    scope: 'system',
    listen: ['127.0.0.1:8888'],
    internalPort: 8890,
    trustedHosts: [],
    guest: true,
    autoExit: true,
    idleTimeoutSeconds: 60,
    workdir: process.cwd(),
  }
}

/**
 * Coerce untrusted input into valid options.
 * @param {unknown} raw candidate values from the browser.
 * @param {InstallOptions} [base] values to keep when the candidate omits a field.
 * @returns {InstallOptions} normalized options.
 */
export function normalizeOptions(raw, base = defaultOptions()) {
  const input = raw !== null && typeof raw === 'object' ? raw : {}
  const scope = input.scope === 'user' ? 'user' : input.scope === 'system' ? 'system' : base.scope

  // Accept the older single `host` + `port` pair as one listen entry.
  const legacy = typeof input.host === 'string' && input.port !== undefined
    ? [`${input.host}:${input.port}`]
    : null
  const candidates = Array.isArray(input.listen)
    ? input.listen
    : typeof input.listen === 'string'
      ? input.listen.split(/[\n,]+/)
      : legacy ?? base.listen
  const listen = [...new Set(candidates.map(normalizeEndpoint).filter(entry => entry !== null))]

  const internalPort = Number(input.internalPort ?? base.internalPort)
  const idleTimeoutSeconds = Number(input.idleTimeoutSeconds ?? base.idleTimeoutSeconds)
  const trustedHosts = Array.isArray(input.trustedHosts)
    ? input.trustedHosts.map(value => String(value).trim()).filter(value => value !== '')
    : typeof input.trustedHosts === 'string'
      ? input.trustedHosts.split(/[,\s]+/).map(value => value.trim()).filter(value => value !== '')
      : base.trustedHosts
  return {
    scope,
    listen: listen.length > 0 ? listen : [...base.listen],
    internalPort: Number.isInteger(internalPort) && internalPort >= 1 && internalPort <= 65535
      ? internalPort
      : base.internalPort,
    trustedHosts: [...new Set(trustedHosts)],
    guest: typeof input.guest === 'boolean' ? input.guest : base.guest,
    autoExit: typeof input.autoExit === 'boolean' ? input.autoExit : base.autoExit,
    idleTimeoutSeconds: Number.isFinite(idleTimeoutSeconds) && idleTimeoutSeconds >= 30 && idleTimeoutSeconds <= 86_400
      ? Math.round(idleTimeoutSeconds)
      : base.idleTimeoutSeconds,
    workdir: typeof input.workdir === 'string' && input.workdir.trim() !== '' ? input.workdir.trim() : base.workdir,
  }
}

/** @returns {Promise<InstallOptions>} remembered options, or the defaults. */
export async function readOptions() {
  try {
    return normalizeOptions(JSON.parse(await readFile(stateFile(), 'utf8')))
  } catch {
    return defaultOptions()
  }
}

/**
 * Persist options atomically.
 * @param {InstallOptions} options normalized options.
 * @returns {Promise<void>} settles after the rename.
 */
export async function writeOptions(options) {
  await mkdir(supportDir(), { recursive: true })
  const temporary = `${stateFile()}.tmp`
  await writeFile(temporary, `${JSON.stringify(options, null, 2)}\n`, 'utf8')
  await rename(temporary, stateFile())
}

/**
 * Pick the address to advertise, preferring the first TCP endpoint.
 * @param {string[]} listen listen entries.
 * @returns {string} `http://host:port`, or '' for a unix-socket-only setup.
 */
export function publicUrlOf(listen) {
  for (const entry of listen) {
    if (entry.includes('/')) continue
    const index = entry.lastIndexOf(':')
    const host = entry.slice(0, index)
    const port = entry.slice(index + 1)
    const urlHost = host.startsWith('[') ? host : host.includes(':') ? `[${host}]` : host
    return `http://${urlHost}:${port}`
  }
  return ''
}
