// Rasterise public/icons/icon.svg en PNG (manifest PWA + apple-touch-icon,
// iOS n'accepte pas le SVG contrairement a Chrome/Android).
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const svgPath = fileURLToPath(new URL('../public/icons/icon.svg', import.meta.url))
const targets = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'apple-touch-icon-180.png', size: 180 },
]

for (const { file, size } of targets) {
  const out = fileURLToPath(new URL(`../public/icons/${file}`, import.meta.url))
  await sharp(svgPath).resize(size, size).png().toFile(out)
  console.log(`Genere ${file} (${size}x${size})`)
}
