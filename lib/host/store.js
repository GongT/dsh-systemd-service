/** Durable install options: remembered even before the units exist. */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

/** Resolve the Harness home the same way the CLI does. */
export function dshHome() {
  const configured = process.env.DSH_HOME
  if (typeof configured === 'string' && configured.trim() !== '') return configured.trim()
  return path.join(homedir(), '.dsh')
}

/** Where this plugin keeps its own remembered choices. */
export function stateDir() {
  return path.join(dshHome(), 'data', 'systemd-service')
}

function stateFile() {
  return path.join(stateDir(), 'options.json')
}

/**
 * @typedef {object} InstallOptions
 * @property {'system'|'user'} scope unit scope.
 * @property {number} port public TCP port the socket unit listens on.
 * @property {string} host bind address handed to `dsh web`.
 * @property {string[]} trustedHosts extra authorities the browser-trust fence accepts.
 * @property {boolean} autoExit stop the service when no client and no work remain.
 * @property {number} idleTimeoutSeconds quiet period before that stop.
 * @property {boolean} socketActivation install and prefer the socket unit.
 * @property {string} workdir WorkingDirectory of the service.
 */

/** @returns {InstallOptions} built-in defaults. */
export function defaultOptions() {
  return {
    scope: 'system',
    port: 8888,
    host: '127.0.0.1',
    trustedHosts: [],
    autoExit: true,
    idleTimeoutSeconds: 600,
    socketActivation: true,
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
  const port = Number(input.port ?? base.port)
  const idleTimeoutSeconds = Number(input.idleTimeoutSeconds ?? base.idleTimeoutSeconds)
  const host = typeof input.host === 'string' && input.host.trim() !== '' ? input.host.trim() : base.host
  const trustedHosts = Array.isArray(input.trustedHosts)
    ? input.trustedHosts.map(value => String(value).trim()).filter(value => value !== '')
    : typeof input.trustedHosts === 'string'
      ? input.trustedHosts.split(/[,\s]+/).map(value => value.trim()).filter(value => value !== '')
      : base.trustedHosts
  return {
    scope,
    port: Number.isInteger(port) && port >= 1 && port <= 65535 ? port : base.port,
    host,
    trustedHosts: [...new Set(trustedHosts)],
    autoExit: typeof input.autoExit === 'boolean' ? input.autoExit : base.autoExit,
    idleTimeoutSeconds: Number.isFinite(idleTimeoutSeconds) && idleTimeoutSeconds >= 30 && idleTimeoutSeconds <= 86_400
      ? Math.round(idleTimeoutSeconds)
      : base.idleTimeoutSeconds,
    socketActivation: typeof input.socketActivation === 'boolean' ? input.socketActivation : base.socketActivation,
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
  await mkdir(stateDir(), { recursive: true })
  const temporary = `${stateFile()}.tmp`
  await writeFile(temporary, `${JSON.stringify(options, null, 2)}\n`, 'utf8')
  await rename(temporary, stateFile())
}
