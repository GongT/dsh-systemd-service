#!/usr/bin/env node
/**
 * Render icon.svg to icon.webp with ffmpeg.
 *
 * ffmpeg decodes the SVG through its librsvg decoder, so no other image tool is
 * needed here. The WebP keeps the icon's transparency and stays lossless, which
 * suits flat artwork.
 *
 * Usage: pnpm run icon [size]      (size defaults to 96)
 */
import { spawnSync } from 'node:child_process'
import { statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const size = Number(process.argv[2] ?? 256)

if (!Number.isInteger(size) || size < 16 || size > 2048) {
  console.error(`icon: size must be a whole number between 16 and 2048, got ${process.argv[2]}`)
  process.exit(1)
}

const source = path.join(root, 'icon.svg')
const target = path.join(root, 'icon.webp')

const result = spawnSync('ffmpeg', [
  '-hide_banner', '-loglevel', 'error', '-y',
  '-i', source,
  '-vf', `scale=${size}:${size}:flags=lanczos`,
  '-frames:v', '1',
  '-c:v', 'libwebp', '-lossless', '1', '-pix_fmt', 'yuva420p',
  target,
], { stdio: 'inherit' })

if (result.error !== undefined) {
  console.error(result.error.code === 'ENOENT'
    ? 'icon: ffmpeg is not installed or not on PATH'
    : `icon: could not run ffmpeg: ${result.error.message}`)
  process.exit(1)
}
if (result.status !== 0) {
  console.error(`icon: ffmpeg failed with exit ${result.status}; if it reports an unknown decoder, this build lacks librsvg`)
  process.exit(result.status ?? 1)
}

const { size: bytes } = statSync(target)
console.log(`icon: ${path.basename(target)} ${size}x${size}, ${bytes} bytes`)
