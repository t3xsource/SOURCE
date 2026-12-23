// Builds the SOURCE brand assets from the supplied logo artwork.
//
//   assets/brand/source-logo.png   (source, white background)
//        -> src/renderer/src/assets/source-logo.png   transparent mark used by the UI
//        -> resources/tray.png                        light silhouette for the tray
//        -> build/icon.ico, resources/icon.ico        app + installer icon
//
// Run with: npm run icons
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import sharp from 'sharp'
import pngToIco from 'png-to-ico'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const SOURCE = resolve(root, 'assets', 'brand', 'source-logo.png')

// A pixel counts as background when every channel is this light *and* it is
// reachable from the border through other light pixels.
const SOLID = 232 // flood-fill entry threshold
const CLEAR = 247 // fully transparent above this

/** Flood-fill the white studio background away, keeping interior highlights. */
async function cutout(input) {
  const image = sharp(input).ensureAlpha()
  const { width, height } = await image.metadata()
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true })
  const channels = info.channels
  const total = width * height

  const light = (index) => {
    const o = index * channels
    return data[o] > SOLID && data[o + 1] > SOLID && data[o + 2] > SOLID
  }

  const background = new Uint8Array(total)
  const queue = new Int32Array(total)
  let head = 0
  let tail = 0

  const seed = (index) => {
    if (background[index] || !light(index)) return
    background[index] = 1
    queue[tail++] = index
  }

  for (let x = 0; x < width; x++) {
    seed(x)
    seed((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    seed(y * width)
    seed(y * width + width - 1)
  }

  while (head < tail) {
    const index = queue[head++]
    const x = index % width
    const y = (index - x) / width
    if (x > 0) seed(index - 1)
    if (x < width - 1) seed(index + 1)
    if (y > 0) seed(index - width)
    if (y < height - 1) seed(index + width)
  }

  const out = Buffer.from(data)
  for (let index = 0; index < total; index++) {
    if (!background[index]) continue
    const o = index * channels
    const luminance = (out[o] + out[o + 1] + out[o + 2]) / 3
    const ramp = (CLEAR - luminance) / (CLEAR - SOLID)
    out[o + 3] = Math.round(Math.max(0, Math.min(1, ramp)) * 255)
  }

  return sharp(out, { raw: { width, height, channels } }).png().toBuffer()
}

/** Light silhouette of the mark, for the Windows tray on a dark taskbar. */
async function silhouette(mark, size, color) {
  const { data, info } = await sharp(mark).resize(size, size).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const out = Buffer.alloc(info.width * info.height * 4)
  for (let i = 0; i < info.width * info.height; i++) {
    out[i * 4] = color.r
    out[i * 4 + 1] = color.g
    out[i * 4 + 2] = color.b
    out[i * 4 + 3] = data[i * info.channels + 3]
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer()
}

const TILE = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1c1729"/>
      <stop offset="52%" stop-color="#100c18"/>
      <stop offset="100%" stop-color="#070509"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.42" r="0.62">
      <stop offset="0%" stop-color="#7c5cff" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#7c5cff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="40%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#bg)"/>
  <rect width="512" height="512" rx="116" fill="url(#glow)"/>
  <rect x="1" y="1" width="510" height="510" rx="115" fill="none" stroke="url(#rim)" stroke-width="2"/>
</svg>`

const ICON_SIZES = [16, 24, 32, 48, 64, 128, 256]

async function appIcon(mark, size) {
  const inner = Math.round(size * 0.74)
  const logo = await sharp(mark).resize(inner, inner, { fit: 'contain' }).toBuffer()
  const tile = await sharp(Buffer.from(TILE)).resize(size, size).toBuffer()
  return sharp(tile)
    .composite([{ input: logo, gravity: 'center' }])
    .png()
    .toBuffer()
}

async function main() {
  const cut = await cutout(SOURCE)
  // Trim the empty margin so the mark fills its box evenly in the UI.
  const trimmed = await sharp(cut).trim({ threshold: 1 }).png().toBuffer()
  const mark = await sharp(trimmed)
    .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer()

  await mkdir(resolve(root, 'src', 'renderer', 'src', 'assets'), { recursive: true })
  await mkdir(resolve(root, 'resources'), { recursive: true })
  await mkdir(resolve(root, 'build'), { recursive: true })

  await writeFile(resolve(root, 'src', 'renderer', 'src', 'assets', 'source-logo.png'), mark)
  await writeFile(resolve(root, 'resources', 'tray.png'), await silhouette(mark, 32, { r: 0xec, g: 0xe7, b: 0xff }))

  const layers = await Promise.all(ICON_SIZES.map((size) => appIcon(mark, size)))
  const ico = await pngToIco(layers)
  await writeFile(resolve(root, 'build', 'icon.ico'), ico)
  await writeFile(resolve(root, 'resources', 'icon.ico'), ico)

  console.log('Brand assets written: renderer logo, tray silhouette, app + installer icons.')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
