// 보틀렌즈 그림 — 원본(docs/design/bottle-2026-12-21, 힉스필드 2026-12-21)을 앱 크기로 줄여 public/ 에 넣는다.
//   npm run bottle:images
// 로고(마크 · 앱 아이콘), 홈의 세 술 그림, 겨울 사진. 공유 그림(public/img/bottle/og.jpg)은 docs/design/bottle-2026-12-21/og.html 을 1200×630 으로 찍은 것.
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const SRC = "docs/design/bottle-2026-12-21";
const OUT = "public/img/bottle";
mkdirSync(OUT, { recursive: true });

// ── 로고 — 렌즈 테의 바깥 둘레만 남기고 밖은 투명하게(어느 바탕에 올려도 흰 네모가 비치지 않게)
const { data, info } = await sharp(`${SRC}/mark-bottle.png`).flatten({ background: "#fff" }).greyscale().raw().toBuffer({ resolveWithObject: true });
let [x0, y0, x1, y1] = [info.width, info.height, 0, 0];
for (let y = 0; y < info.height; y++)
  for (let x = 0; x < info.width; x++)
    if (data[y * info.width + x] < 110) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
const N = 1200;
const ring = await sharp(`${SRC}/mark-bottle.png`)
  .extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 })
  .resize(N, N, { fit: "fill" }) // 원본 테가 세로로 2% 길다 — 동그랗게
  .ensureAlpha()
  .composite([{ input: Buffer.from(`<svg width="${N}" height="${N}"><circle cx="${N / 2}" cy="${N / 2}" r="${N / 2 - 3}" fill="#fff"/></svg>`), blend: "dest-in" }])
  .png()
  .toBuffer();
const mark = (size) => sharp(ring).resize(size, size, { kernel: "lanczos3" });
await mark(576).webp({ quality: 88, alphaQuality: 100 }).toFile("public/icons/mark-bottle.webp"); // 분석 중 화면 190px
await mark(112).webp({ quality: 92, alphaQuality: 100 }).toFile("public/icons/mark-bottle-s.webp"); // 이름 줄 28px

/** 앱 아이콘 — ratio 는 판에서 마크가 차지하는 폭. bg 가 없으면 투명 판에 흰 테두리(어두운 브라우저 탭에서 검은 테가 묻히지 않게) */
async function icon(size, ratio, file, bg = null) {
  const m = Math.round(size * ratio);
  const rim = Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`);
  await sharp({ create: { width: size, height: size, channels: 4, background: bg || { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([...(bg ? [] : [{ input: rim }]), { input: await mark(m).png().toBuffer(), left: Math.round((size - m) / 2), top: Math.round((size - m) / 2) }])
    .png({ compressionLevel: 9, palette: true, quality: 100, effort: 10 })
    .toFile(`public/icons/${file}`);
}
await icon(192, 0.93, "app-bottle-192.png"); // 브라우저 탭 · 설치 창 — 작게 보이므로 꽉 채운다
await icon(512, 0.93, "app-bottle-512.png");
await icon(180, 0.76, "app-bottle-180.png", "#ffffff"); // 아이폰 홈 화면 — 투명하면 검은 판이 된다
await icon(512, 0.68, "app-bottle-maskable-512.png", "#ffffff"); // 안드로이드 — 기기마다 다른 모양으로 잘라도 테가 남게

// ── 세 술(와인잔 · 사케 · 위스키잔) — 투명 바탕, 둘레 여백만 잘라 낸다
const trio = await sharp(`${SRC}/trio.png`).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 6 }).png().toBuffer({ resolveWithObject: true });
for (const w of [480, 960]) await sharp(trio.data).resize({ width: w }).webp({ quality: 82, alphaQuality: 90 }).toFile(`${OUT}/trio-${w}.webp`);

// ── 겨울 따뜻한 술 — 넓은 화면은 왼쪽이 빈 사진 그대로, 폰은 쟁반 쪽만
const winter = sharp(`${SRC}/winter-warm.png`);
const wm = await winter.metadata();
await winter.clone().resize({ width: 1680 }).jpeg({ quality: 82, mozjpeg: true }).toFile(`${OUT}/winter-warm.jpg`);
const left = Math.round(wm.width * 0.4);
await winter.clone().extract({ left, top: 0, width: wm.width - left, height: wm.height }).resize({ width: 960 }).jpeg({ quality: 82, mozjpeg: true }).toFile(`${OUT}/winter-warm-m.jpg`);

console.log(`마크 테 ${x1 - x0 + 1}×${y1 - y0 + 1} · 세 술 ${trio.info.width}×${trio.info.height} · 겨울 ${wm.width}×${wm.height}`);
