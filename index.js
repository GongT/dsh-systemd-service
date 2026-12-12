/**
 * Host half of @gongt/dsh-systemd-service.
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

  // The channel needs both services: Connection owns the registry and WebServer
  // owns the route it registers. Waiting for the pair keeps a boot-time race
  // (WebServer not up yet) from leaving the page without a Host half.
  ctx.inject(['connection', 'webServer'], (scope) => {
    scope.effect(() => {
      const remove = scope.connection.rpc.handle(CHANNEL, (endpoint, payload) => runtime.handle(endpoint, payload))
      return async () => { await remove() }
    }, 'systemd-service: rpc channel')
  })
}
