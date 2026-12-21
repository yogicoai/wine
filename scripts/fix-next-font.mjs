// 빌드 전에 next/font 의 한 줄을 고친다.
//
// 구글 글꼴 서버가 가끔 확장자 없는 주소(fonts.gstatic.com/l/font?kit=…)를 준다 — 2026-12-21 에 재 보니 150번에 5번.
// next 16.3 까지는 주소 끝에서 확장자를 읽다가 "Cannot read properties of null (reading '1')" 로 빌드가 통째로 멈춘다.
// 글꼴이 여섯이라 빌드 대여섯 번에 한 번꼴이다. 받아 오는 파일은 늘 woff2 이므로 못 읽으면 woff2 로 본다(next 16.4 의 수정과 같다).
//
// next 를 16.4 이상으로 올리면 그 줄이 없어 아무 일도 하지 않는다 — 그때 이 파일과 부르는 두 곳(package.json build · scripts/dev.mjs)을 지우면 된다.

import fs from "node:fs";
import { fileURLToPath } from "node:url";

const FILE = fileURLToPath(new URL("../node_modules/next/dist/compiled/@next/font/dist/google/loader.js", import.meta.url));
const OLD = "const ext = /\\.(woff|woff2|eot|ttf|otf)$/.exec(googleFontFileUrl)[1];";
const NEW = "const ext = (/\\.(woff|woff2|eot|ttf|otf)$/.exec(googleFontFileUrl) || [0, 'woff2'])[1];";

try {
  const src = fs.readFileSync(FILE, "utf8");
  if (src.includes(OLD)) {
    fs.writeFileSync(FILE, src.replace(OLD, () => NEW));
    console.log("▸ next/font — 확장자 없는 구글 글꼴 주소도 받도록 고침");
  }
} catch (e) {
  // 못 고쳐도 빌드는 대개 된다 — 막지 않고 알리기만 한다
  console.warn("▸ next/font 를 고치지 못함:", e.message);
}
