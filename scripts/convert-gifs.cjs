/**
 * Convert character animation GIFs to animated WebP (~70-80% smaller, same look).
 *
 * Usage (sharp is not a project dependency, install it temporarily):
 *   npm i --no-save sharp && node scripts/convert-gifs.cjs [gif-dir]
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
// q50 is visually identical to the GIFs at the size they're shown (checked frame by frame)
const QUALITY = { bg: 45, default: 50, fire: 50, win: 50, die: 50 };
// Source GIFs: src/assets/images/<id>/<name>.gif, or a folder of <id>_<name>.gif passed as argv[2]
// (the originals live in git history: git show 913be3b:src/assets/images/1/fire.gif)
const SRC = process.argv[2];

(async () => {
  let before = 0;
  let after = 0;
  const dirs = fs.readdirSync(ROOT).filter((d) => /^\d+$/.test(d));
  for (const dir of dirs) {
    for (const name of NAMES) {
      const input = SRC
        ? path.join(SRC, `${dir}_${name}.gif`)
        : path.join(ROOT, dir, `${name}.gif`);
      if (!fs.existsSync(input)) continue;
      const output = path.join(ROOT, dir, `${name}.webp`);
      await sharp(input, { animated: true })
        .webp({
          quality: QUALITY[name],
          effort: 6,
          smartSubsample: true,
          minSize: true,
          mixed: true,
        })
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
