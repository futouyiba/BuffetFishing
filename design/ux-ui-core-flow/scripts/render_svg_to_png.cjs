#!/usr/bin/env node

const sharp = require("sharp");

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  throw new Error("usage: render_svg_to_png.cjs <input.svg> <output.png>");
}

sharp(input, { density: 120 })
  .png({ compressionLevel: 9 })
  .toFile(output)
  .then(() => process.stdout.write(`rendered ${output}\n`));
