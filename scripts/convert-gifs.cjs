/**
 * Convert character animation GIFs to animated WebP (~70-80% smaller, same look).
 *
 * Usage (sharp is not a project dependency, install it temporarily):
 *   npm i --no-save sharp && node scripts/convert-gifs.cjs
 *
 * Converts src/assets/images/<id>/{bg,default,fire,win,die}.gif -> .webp next to them.
 * Delete the .gif files afterwards; the game only references .webp.
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..', 'src', 'assets', 'images');
const NAMES = ['bg', 'default', 'fire', 'win', 'die'];
// Backgrounds are large and sit behind the board, so they tolerate lower quality
const QUALITY = { bg: 60, default: 75, fire: 75, win: 75, die: 75 };

(async () => {
  let before = 0;
  let after = 0;
  const dirs = fs.readdirSync(ROOT).filter((d) => /^\d+$/.test(d));
  for (const dir of dirs) {
    for (const name of NAMES) {
      const input = path.join(ROOT, dir, `${name}.gif`);
      if (!fs.existsSync(input)) continue;
      const output = path.join(ROOT, dir, `${name}.webp`);
      await sharp(input, { animated: true })
        .webp({ quality: QUALITY[name], effort: 5, smartSubsample: true })
        .toFile(output);
      const a = fs.statSync(input).size;
      const b = fs.statSync(output).size;
      before += a;
      after += b;
      console.log(`${dir}/${name}: ${(a / 1024) | 0}KB -> ${(b / 1024) | 0}KB`);
    }
  }
  console.log(`Total: ${(before / 1048576).toFixed(1)}MB -> ${(after / 1048576).toFixed(1)}MB`);
})();
