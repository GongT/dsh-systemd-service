/** Small promise wrapper around child processes; systemd integration is command based. */
import { execFile } from 'node:child_process'

/**
 * Run one command to completion.
 * @param {string} command executable name or absolute path.
 * @param {string[]} args arguments, never interpolated into a shell.
 * @param {object} [options] execFile options; `timeout` and `maxBuffer` have defaults.
 * @returns {Promise<{ok: boolean, code: number, signal: string|null, stdout: string, stderr: string, failure?: string}>}
 */
export function run(command, args, options = {}) {
  return new Promise((resolve) => {
    const child = execFile(
      command,
      args,
      { timeout: 30_000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, ...options },
      (error, stdout, stderr) => {
        resolve({
          ok: error === null || error === undefined,
          code: error === null || error === undefined ? 0 : typeof error.code === 'number' ? error.code : 1,
          signal: error && typeof error.signal === 'string' ? error.signal : null,
          stdout: String(stdout ?? ''),
          stderr: String(stderr ?? ''),
          ...(error === null || error === undefined ? {} : { failure: error.message }),
        })
      },
    )
    child.on('error', () => { /* reported through the callback */ })
  })
}

/**
 * Resolve one executable the way a login shell would, without spawning a shell.
 * @param {string} name executable name.
 * @param {string[]} [extraDirs] directories searched before PATH.
 * @returns {Promise<string|null>} absolute path, or null when nothing matched.
 */
export async function which(name, extraDirs = []) {
  const path = await import('node:path')
  const fs = await import('node:fs/promises')
  const dirs = [
    ...extraDirs,
    ...String(process.env.PATH ?? '').split(path.delimiter),
  ].filter(dir => dir.length > 0)
  for (const dir of dirs) {
    const candidate = path.join(dir, name)
    try {
      const stat = await fs.stat(candidate)
      if (stat.isFile()) return candidate
    } catch {
      /* keep looking */
    }
  }
  return null
}
