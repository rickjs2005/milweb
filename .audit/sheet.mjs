// A contact sheet of captures: node .audit/sheet.mjs --out=.audit/final/x.png a.png b.png ... [--cols=3] [--width=640]
import sharp from "sharp";

const flags = Object.fromEntries(
  process.argv.slice(2).filter((arg) => arg.startsWith("--")).map((arg) => arg.slice(2).split("=")),
);
const files = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const cols = Number(flags.cols ?? 3);
const width = Number(flags.width ?? 640);
const height = Math.round((width * 9) / 16);
const gap = 12;
const rows = Math.ceil(files.length / cols);

const tiles = await Promise.all(
  files.map(async (file, index) => ({
    input: await sharp(file).resize(width, height, { fit: "cover" }).toBuffer(),
    left: gap + (index % cols) * (width + gap),
    top: gap + Math.floor(index / cols) * (height + gap),
  })),
);
await sharp({
  create: {
    width: gap + cols * (width + gap),
    height: gap + rows * (height + gap),
    channels: 3,
    background: "#100f0e",
  },
})
  .composite(tiles)
  .png()
  .toFile(flags.out);
console.log(`${files.length} captures -> ${flags.out}`);
