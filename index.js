/**
 * Host half of @local/dsh-systemd-service.
 *
 * Everything systemd-facing lives in `./lib/host`: unit generation, `systemctl`
 * invocations, `systemd-notify` notifications, the socket-activation relay and
 * the idle watcher. This module only owns activation and the browser channel.
 */
import { CHANNEL, SystemdRuntime } from './lib/host/runtime.js'

/** Stable Cordis plugin name. */
export const name = 'systemd-service'

/**
 * Activate the runtime and publish its endpoints on the browser transport.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host plugin context.
 * @param {object} [config] patch configuration (notify / autoExit / idle windows).
 */
export function apply(ctx, config) {
  const runtime = new SystemdRuntime(ctx, config ?? {})

  ctx.effect(() => {
    void runtime.start().catch((error) => {
      runtime.note(`startup failed: ${error instanceof Error ? error.message : String(error)}`)
    })
    return () => runtime.dispose()
  }, 'systemd-service: runtime')

  // The channel is a browser transport feature: a headless Host still runs the
  // service side (readiness, idle stop) without one.
  ctx.inject(['connection'], (scope) => {
    scope.effect(() => {
      const remove = scope.connection.rpc.handle(CHANNEL, (endpoint, payload) => runtime.handle(endpoint, payload))
      return async () => { await remove() }
    }, 'systemd-service: rpc channel')
  })
}
