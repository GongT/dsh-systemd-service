/**
 * Host half of @gongt/dsh-systemd-service.
 *
 * Everything systemd-facing lives in `./lib/host`: unit generation, `systemctl`
 * invocations, `systemd-notify` notifications, the socket relay and the idle
 * watcher. This module owns activation and the browser channel.
 */
import { CHANNEL, SystemdRuntime } from './lib/host/runtime.js'

/** Stable Cordis plugin name. */
export const name = 'systemd-service'

/** Registration retries: a reloading sibling can still hold the route for a moment. */
const REGISTER_ATTEMPTS = 12
const REGISTER_RETRY_MS = 1_500

/**
 * Answer one browser RPC on the plugin's own route, speaking the exact envelope
 * the Client caller expects.
 * @param {SystemdRuntime} runtime endpoint owner.
 * @param {import('node:http').IncomingMessage} request incoming request.
 * @param {import('node:http').ServerResponse} response response owned here.
 */
async function serveEnvelope(runtime, request, response) {
  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'POST', 'Cache-Control': 'no-store' })
    response.end()
    return
  }
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  let body
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
    response.end('body is not JSON')
    return
  }
  const rpcId = typeof body?.rpcId === 'string' ? body.rpcId : 'invalid-request'
  const method = typeof body?.method === 'string' ? body.method : ''
  let result
  try {
    result = await runtime.handle(method, body?.payload ?? null)
  } catch (error) {
    result = {
      ok: false,
      error: {
        code: 'systemd/failed',
        message: error instanceof Error ? error.message : String(error),
        details: {},
      },
    }
  }
  response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify({ type: 'server-response', rpcId, result }))
}

/**
 * Activate the runtime and publish its endpoints on the browser transport.
 * @param {import('@deepseek-ai/cordis').Context} ctx Host plugin context.
 * @param {object} [config] patch configuration (notify / autoExit / idle windows).
 */
export function apply(ctx, config) {
  const runtime = new SystemdRuntime(ctx, config ?? {})
  void runtime.logEvent('host half activated')

  ctx.effect(() => {
    void runtime.start().catch((error) => {
      const reason = error instanceof Error ? error.message : String(error)
      runtime.note(`startup failed: ${reason}`)
      void runtime.logEvent(`startup failed: ${reason}`)
    })
    return () => runtime.dispose()
  }, 'systemd-service: runtime')

  // The channel owns its own route instead of going through the Connection
  // registry: that registry needs the WebServer inside its own effect, and a
  // boot-time or reload-time miss there left the page with a bare HTTP 405 and
  // no way to say why. Registration retries, so a sibling instance that still
  // holds the path while it unloads cannot win the race.
  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => {
      let remove = () => {}
      let disposed = false
      let attempts = 0
      const register = () => {
        if (disposed) return
        try {
          remove = scope.webServer.register({
            kind: 'prefix',
            path: CHANNEL,
            auth: 'required',
            handler: (request, response) => serveEnvelope(runtime, request, response),
          })
          runtime.setChannel('own-route')
          runtime.note('rpc channel registered')
          void runtime.logEvent('rpc channel registered on the web server')
        } catch (error) {
          attempts += 1
          const reason = error instanceof Error ? error.message : String(error)
          runtime.note(`rpc channel registration failed: ${reason}`)
          void runtime.logEvent(`rpc channel registration failed (attempt ${attempts}): ${reason}`)
          if (attempts >= REGISTER_ATTEMPTS) {
            runtime.setChannel('failed')
            return
          }
          const timer = setTimeout(register, REGISTER_RETRY_MS)
          if (typeof timer.unref === 'function') timer.unref()
        }
      }
      register()
      return () => {
        disposed = true
        runtime.setChannel('none')
        remove()
      }
    }, 'systemd-service: rpc channel')
  })
}
