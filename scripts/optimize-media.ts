// npm run media: assets/ (raw photos, not in the repository) → webapp/public/media/rosynka/<name>-<width>.webp.
// The size of a photo is fixed by its kind, so the catalog's grid never jumps.
import { mkdir, readdir, stat } from "node:fs/promises";
import { join, parse } from "node:path";
import sharp from "sharp";
import { MEDIA_WIDTHS } from "../shared/constants";

const FROM = "assets";
const TO = "webapp/public/media/rosynka";
/** Width : height, and the part that is kept when the raw photo is wider. */
const shapeOf = (name: string): { ratio: number; keep: "left" | "centre" } =>
  name.startsWith("banner_") ? { ratio: 2, keep: "left" } : /^(cat_|avatar)/.test(name) ? { ratio: 1, keep: "centre" } : { ratio: 4 / 5, keep: "centre" };

await mkdir(TO, { recursive: true });
const files = (await readdir(FROM)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
if (files.length === 0) throw new Error(`No photos in ${FROM}/`);
let bytes = 0;
// Photos one by one, the sizes of each side by side.
for (const file of files) {
  const { name } = parse(file);
  const { ratio, keep } = shapeOf(name);
  await Promise.all(MEDIA_WIDTHS.map(async (width) => {
    const out = join(TO, `${name}-${width}.webp`);
    await sharp(join(FROM, file))
      .rotate()
      .resize({ width, height: Math.round(width / ratio), fit: "cover", position: keep })
      .webp({ quality: width >= 800 ? 76 : 80, effort: 6 })
      .toFile(out);
    bytes += (await stat(out)).size;
  }));
}
console.log(`${files.length} photos, ${files.length * MEDIA_WIDTHS.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MB → ${TO}`);
