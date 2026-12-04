// Generates every CompDesk app icon from one design.
// Run: node scripts/generate-icons.mjs
// Writes: app/favicon.ico, public/favicon.ico,
//         public/icon-192.png, public/icon-512.png, public/icon-maskable-512.png,
//         public/apple-touch-icon.png
import { writeFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { ImageResponse } from 'next/og.js'

const NAVY = '#072B56'
const BLUE = '#1D569E'

// The mark: white hex outline around the CEM three-faced cube (24x24 viewBox).
function mark(px) {
  return h('svg', { width: px, height: px, viewBox: '0 0 24 24' },
    h('polygon', { points: '12,1.5 21.5,7 21.5,17 12,22.5 2.5,17 2.5,7', fill: 'none', stroke: '#FFFFFF', strokeWidth: 1.7, strokeLinejoin: 'round' }),
    h('polygon', { points: '6.0,8.62 12.0,5.26 18.0,8.62 12.0,11.98', fill: '#5B9BE6' }),
    h('polygon', { points: '6.0,8.62 12.0,11.98 12.0,18.94 6.0,15.58', fill: '#2F74C8' }),
    h('polygon', { points: '12.0,11.98 18.0,8.62 18.0,15.58 12.0,18.94', fill: '#1D569E' }),
  )
}

// size: canvas px. markScale: mark size as a share of the canvas.
// radius: corner radius as a share (0 = full-bleed square). band: blue strip at the bottom.
function icon(size, { markScale, radius = 0, band = true }) {
  const bandH = Math.max(1, Math.round(size * 0.055))
  return h('div', {
    style: { width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', background: NAVY, borderRadius: Math.round(size * radius), overflow: 'hidden' },
  },
    mark(Math.round(size * markScale)),
    band ? h('div', { style: { position: 'absolute', left: 0, right: 0, bottom: 0, height: bandH, background: BLUE } }) : null,
  )
}

async function png(size, opts) {
  const res = new ImageResponse(icon(size, opts), { width: size, height: size })
  return Buffer.from(await res.arrayBuffer())
}

// ICO container holding PNG images (supported by all current browsers).
function ico(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4)
  const dir = Buffer.alloc(16 * images.length)
  let offset = 6 + dir.length
  images.forEach(({ size, data }, i) => {
    const o = i * 16
    dir.writeUInt8(size >= 256 ? 0 : size, o); dir.writeUInt8(size >= 256 ? 0 : size, o + 1)
    dir.writeUInt8(0, o + 2); dir.writeUInt8(0, o + 3)
    dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6)
    dir.writeUInt32LE(data.length, o + 8); dir.writeUInt32LE(offset, o + 12)
    offset += data.length
  })
  return Buffer.concat([header, dir, ...images.map(i => i.data)])
}

// "any": rounded square for desktop installs, browser tabs and Android without masking.
const any = { markScale: 0.62, radius: 0.22 }
// iOS rounds the corners itself and needs an opaque, full-bleed square.
const apple = { markScale: 0.6, radius: 0 }
// Android masks to a circle or squircle; keep the mark inside the central safe zone.
const maskable = { markScale: 0.5, radius: 0, band: false }
// Tiny favicons: bigger mark, no band (it would be a smear at 16px).
const tiny = { markScale: 0.8, radius: 0.2, band: false }

const out = {
  'public/icon-192.png': await png(192, any),
  'public/icon-512.png': await png(512, any),
  'public/icon-maskable-512.png': await png(512, maskable),
  'public/apple-touch-icon.png': await png(180, apple),
}
const favicon = ico([
  { size: 16, data: await png(16, tiny) },
  { size: 32, data: await png(32, tiny) },
  { size: 48, data: await png(48, tiny) },
])
out['app/favicon.ico'] = favicon
out['public/favicon.ico'] = favicon

for (const [path, data] of Object.entries(out)) {
  writeFileSync(path, data)
  console.log(`${path}  ${data.length} bytes`)
}
