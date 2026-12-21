// 보틀렌즈 공유 그림 — docs/design/bottle-2026-12-21/og.html 을 Edge(화면 없이)로 1200×630 으로 찍어 public/img/bottle/og.jpg 로 넣는다.
//   node scripts/bottle-og.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const EDGE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
const dir = mkdtempSync(join(tmpdir(), "og-"));
const shot = join(dir, "og.png");
execFileSync(EDGE, [
  "--headless=new", `--user-data-dir=${join(dir, "p")}`, "--no-first-run", "--hide-scrollbars", "--allow-file-access-from-files",
  "--force-device-scale-factor=2", "--window-size=1200,630", "--virtual-time-budget=4000", `--screenshot=${shot}`,
  pathToFileURL(resolve("docs/design/bottle-2026-12-21/og.html")).href,
], { stdio: "ignore", timeout: 60000 });
const m = await sharp(shot).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toFile("public/img/bottle/og.jpg");
unlinkSync(shot);
console.log(`og.jpg ${m.width}×${m.height} ${Math.round(m.size / 1024)}KB`);
