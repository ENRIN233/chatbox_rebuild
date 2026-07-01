// Generate Android launcher icons from user's PNG
const sharp = require('sharp');
const path = require('path');

const srcImg = 'C:/Users/hasu/Downloads/8c.png';
const baseDir = 'android/app/src/main/res';

const sizes = [
  { density: 'mdpi', size: 48 },
  { density: 'hdpi', size: 72 },
  { density: 'xhdpi', size: 96 },
  { density: 'xxhdpi', size: 144 },
  { density: 'xxxhdpi', size: 192 },
];

async function generate() {
  for (const { density, size } of sizes) {
    const dir = path.join(baseDir, `mipmap-${density}`);
    await sharp(srcImg)
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toFile(path.join(dir, 'ic_launcher.png'));
    await sharp(srcImg)
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toFile(path.join(dir, 'ic_launcher_foreground.png'));
    await sharp(srcImg)
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toFile(path.join(dir, 'ic_launcher_round.png'));
    console.log(`Generated: ${density} (${size}x${size})`);
  }
  console.log('Done! All icons generated.');
}

generate().catch(err => console.error(err));