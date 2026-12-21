"use client";
// 분석 결과를 이미지 한 장으로 그린다 (인스타 4:5 / 카톡 공유용).
// 서버를 거치지 않고 브라우저 캔버스에서 만들기 때문에 비용도 지연도 없다.

import { catOf } from "./cats";
import { APP, BOTTLE, THEME, UI, kindBottle, lightOf } from "./appProfile";
import { t } from "./i18n";

const W = 1080;
const H = 1350;

// 밝은 디자인(와인 · 사케, app/light.css)은 카드도 흰 바탕 · 고딕 · 앱 색 하나 — 화면과 공유 카드가 다른 앱처럼 보이면 안 된다.
// 그 밖의 앱은 예전 셀러 톤(검정 + 금박) 그대로.
const LIGHT = UI === "light";
const PRETENDARD = `"Pretendard Variable", Pretendard`;

const GOLD = THEME.accent;
const GOLD_HI = "#ecd7a4";
const GOLD_LO = "#8f6f3d";
const INK = LIGHT ? "#1d1b18" : "#efe7d6";
const INK_DIM = LIGHT ? "#6a635a" : "#9a907e";
const LINE = LIGHT ? "rgba(70, 55, 35, 0.14)" : THEME.accentFill;
const BG = LIGHT ? "#ffffff" : "#12100c";

// next/font가 만든 실제 폰트 이름을 CSS 변수에서 읽어 온다
function fonts() {
  const root = getComputedStyle(document.documentElement);
  const pick = (name, fallback) => (root.getPropertyValue(name) || "").trim() || fallback;
  const sans = `${pick("--font-sans-kr", "")} , "Malgun Gothic", sans-serif`.replace(/^\s*,/, "");
  // 밝은 디자인은 제목 · 본문 모두 Pretendard(못 받으면 Noto Sans KR)
  if (LIGHT) return { display: `${PRETENDARD}, ${sans}`, serif: `${PRETENDARD}, ${sans}`, sans: `${PRETENDARD}, ${sans}` };
  return {
    display: `${pick("--font-display", "Georgia")}, "Noto Serif KR", serif`,
    serif: `${pick("--font-serif-kr", "")} , "Malgun Gothic", serif`.replace(/^\s*,/, ""),
    sans,
  };
}

// 다른 도메인 이미지는 그대로 캔버스에 올릴 수 없으므로 우리 서버를 거쳐 불러온다.
// 중계는 우리 이미지 호스팅만 허용하므로, 판매처 이미지가 들어오면 여기서 막히고
// 주종 엠블럼으로 대체된다 — 남의 상품 사진이 공유 카드에 합성되지 않게 하려는 것이다.
function sameOrigin(src) {
  if (!/^https?:\/\//i.test(src)) return src; // data:, blob:, 상대 경로는 그대로
  try {
    if (new URL(src).origin === location.origin) return src;
  } catch {
    return src;
  }
  return `/api/img?u=${encodeURIComponent(src)}`;
}

function loadImage(src, { crossOrigin } = {}) {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // 실패해도 카드 생성은 계속한다
    img.src = src;
  });
}

// 글자를 폭에 맞춰 줄바꿈하고, 최대 줄 수를 넘으면 말줄임
function wrap(ctx, text, maxWidth, maxLines) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";

  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);

  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth) {
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines;
}

function goldGradient(ctx, y, height) {
  const g = ctx.createLinearGradient(0, y, 0, y + height);
  g.addColorStop(0, "#f6ecd4");
  g.addColorStop(0.45, GOLD_HI);
  g.addColorStop(1, GOLD_LO);
  return g;
}

// 두 색을 미리 섞은 불투명한 색 — 캔버스는 투명한 색에서 불투명한 색으로 번질 때 가운데가 어둡게 떠 병 둘레에 고리가 생긴다
function blend(hex, base, p) {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [a, b] = [rgb(hex), rgb(base)];
  return `rgb(${a.map((v, i) => Math.round(v * p + b[i] * (1 - p))).join(",")})`;
}

// 4~6축 레이더 (결과 화면과 같은 형태)
function drawRadar(ctx, profile, cx, cy, r, accent) {
  const n = profile.length;
  const angle = (i) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i, radius) => [cx + Math.cos(angle(i)) * radius, cy + Math.sin(angle(i)) * radius];

  ctx.lineWidth = 1.5;
  for (const f of [0.33, 0.66, 1]) {
    ctx.beginPath();
    profile.forEach((_, i) => {
      const [x, y] = pt(i, r * f);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = LINE;
    ctx.stroke();
  }

  profile.forEach((_, i) => {
    const [x, y] = pt(i, r);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.strokeStyle = LINE;
    ctx.stroke();
  });

  ctx.beginPath();
  profile.forEach((p, i) => {
    const value = Math.max(0, Math.min(100, p.value || 0)) / 100;
    const [x, y] = pt(i, r * value);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = LIGHT ? `${accent}38` : "rgba(212,178,120,0.22)";
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  return pt;
}

/**
 * 결과 → PNG Blob
 * @param {object} result 분석 결과
 * @param {string|null} thumb 사진/상품 이미지 주소 (없으면 주종 엠블럼)
 */
export async function renderShareCard(result, thumb) {
  await document.fonts?.ready;

  const f = fonts();
  const cat = catOf(result.category);
  // 색은 그 술의 것 — 보틀렌즈는 와인 · 사케 · 위스키 색이 다르다
  const look = LIGHT ? lightOf(result.category) : null;
  const accent = look?.accent || GOLD;
  // 술 색은 AI 가 적은 값이라 #RRGGBB 가 아닐 때가 있다 — 그대로 캔버스에 넣으면 카드가 통째로 안 만들어진다
  const tint = /^#[0-9a-f]{6}$/i.test(result.liquidColor || "") ? result.liquidColor : null;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // ── 배경: 셀러 톤 + 술 색으로 은은한 글로우
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, 120, 40, W / 2, 260, 720);
  glow.addColorStop(0, `${tint || THEME.wineish}${LIGHT ? "30" : "55"}`);
  glow.addColorStop(1, LIGHT ? "rgba(255,255,255,0)" : "rgba(18,16,12,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // ── 이중 헤어라인 프레임 — 밝은 디자인은 테두리 없이 여백으로 둔다
  if (!LIGHT) {
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.strokeRect(44, 44, W - 88, H - 88);
    ctx.strokeStyle = "rgba(212,178,120,0.12)";
    ctx.lineWidth = 1;
    ctx.strokeRect(58, 58, W - 116, H - 116);
  }

  // ── 상단 브랜드
  ctx.textAlign = "center";
  if (LIGHT) {
    ctx.fillStyle = BOTTLE ? INK : look.accentText;
    ctx.font = `700 34px ${f.display}`;
    // 보틀렌즈는 이름 앞에 렌즈 마크를 붙인다 — 카톡 · 인스타로 나가는 그림이라 앱이 드러나야 한다
    const mark = BOTTLE ? await loadImage("/icons/mark-bottle.webp") : null;
    const shift = mark ? 32 : 0; // 마크 52 + 사이 12 의 절반
    ctx.fillText(APP.nameEn, W / 2 + shift, 128);
    if (mark) ctx.drawImage(mark, W / 2 + shift - ctx.measureText(APP.nameEn).width / 2 - 64, 90, 52, 52);
  } else {
    ctx.fillStyle = GOLD;
    ctx.font = `500 26px ${f.display}`;
    ctx.letterSpacing = "10px";
    ctx.fillText(APP.nameEn.toUpperCase(), W / 2, 128);
    ctx.letterSpacing = "0px";
  }

  // ── 이미지 (사진 → 실패 시 엠블럼)
  const imgY = 176;
  const imgSize = 232;
  let drawn = null;
  if (thumb) drawn = await loadImage(sameOrigin(thumb), { crossOrigin: "anonymous" });
  // 사진이 없으면 그 종류의 대표 병(밝은 디자인), 그것도 없으면 주종 엠블럼
  const generic = drawn ? null : kindBottle(result);
  if (generic) drawn = await loadImage(generic);
  if (!drawn && !LIGHT) drawn = await loadImage(`/icons/cat/${result.category}.png`);

  if (drawn) {
    const box = imgSize;
    const x = (W - box) / 2;
    // 사진은 정사각으로 잘라 넣고, 엠블럼은 여백을 두고 그대로 둔다
    const isPhoto = !!(thumb || generic) && drawn.naturalWidth > 0 && !drawn.src.includes("/icons/cat/");
    // 밝은 디자인 + 판매처 · 카탈로그 사진(흰 바탕) — 결과 화면처럼 술 색이 번지는 둥근 판에 곱하기로 녹여 넣는다
    if (LIGHT && isPhoto && /^https?:|^\//.test(generic || thumb)) {
      const r = 44;
      ctx.save();
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, imgY, box, box, r);
      else ctx.rect(x, imgY, box, box);
      ctx.clip();
      const plate = ctx.createRadialGradient(W / 2, imgY + box * 0.58, 10, W / 2, imgY + box * 0.58, box * 0.75);
      plate.addColorStop(0, blend(tint || accent, "#ffffff", 0.24));
      plate.addColorStop(0.6, "#fbf9f6");
      plate.addColorStop(1, look.tile2);
      ctx.fillStyle = look.tile;
      ctx.fillRect(x, imgY, box, box);
      ctx.fillStyle = plate;
      ctx.fillRect(x, imgY, box, box);
      const scale = Math.min((box * 0.86) / drawn.naturalWidth, (box * 0.86) / drawn.naturalHeight);
      const w = drawn.naturalWidth * scale;
      const h = drawn.naturalHeight * scale;
      ctx.globalCompositeOperation = "multiply";
      ctx.drawImage(drawn, (W - w) / 2, imgY + (box - h) / 2, w, h);
      ctx.restore();
    } else if (isPhoto) {
      const side = Math.min(drawn.naturalWidth, drawn.naturalHeight);
      const sx = (drawn.naturalWidth - side) / 2;
      const sy = (drawn.naturalHeight - side) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, imgY, box, box);
      ctx.clip();
      ctx.drawImage(drawn, sx, sy, side, side, x, imgY, box, box);
      ctx.restore();
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, imgY, box, box);
    } else {
      const scale = Math.min((box * 0.86) / drawn.naturalWidth, (box * 0.86) / drawn.naturalHeight);
      const w = drawn.naturalWidth * scale;
      const h = drawn.naturalHeight * scale;
      ctx.drawImage(drawn, (W - w) / 2, imgY + (box - h) / 2, w, h);
    }
  }

  // ── 주종
  let y = imgY + imgSize + 62;
  ctx.fillStyle = look?.accentText || GOLD;
  ctx.font = `${LIGHT ? 600 : 500} 24px ${f.sans}`;
  ctx.letterSpacing = LIGHT ? "0px" : "6px";
  ctx.fillText(t(cat.label).toUpperCase(), W / 2, y);
  ctx.letterSpacing = "0px";

  // ── 제품명 — 밝은 디자인은 금박 대신 잉크색 굵은 고딕
  y += 72;
  ctx.font = LIGHT ? `700 60px ${f.display}` : `500 62px ${f.display}`;
  const nameLines = wrap(ctx, result.name, W - 220, 2);
  nameLines.forEach((line, i) => {
    ctx.fillStyle = LIGHT ? INK : goldGradient(ctx, y + i * 74 - 50, 70);
    ctx.fillText(line, W / 2, y + i * 74);
  });
  y += (nameLines.length - 1) * 74;

  // ── 구분선
  y += 44;
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 150, y);
  ctx.lineTo(W / 2 - 22, y);
  ctx.moveTo(W / 2 + 22, y);
  ctx.lineTo(W / 2 + 150, y);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = `18px ${f.sans}`;
  ctx.fillText("✦", W / 2, y + 7);

  // ── 생산자·빈티지·지역
  y += 52;
  ctx.fillStyle = INK_DIM;
  ctx.font = `28px ${f.serif}`;
  const meta = [result.producer, result.vintage, result.region, result.alcohol]
    .filter(Boolean)
    .join("  ·  ");
  const metaLines = wrap(ctx, meta, W - 200, 2);
  metaLines.forEach((line, i) => ctx.fillText(line, W / 2, y + i * 40));
  y += Math.max(0, metaLines.length - 1) * 40;

  // ── 레이더 + 축 이름 — 이름이 두 줄이면 그만큼 내려 작게 그린다. 설명은 맨 아래 축 이름에서 한 줄 띄운다
  let notesY = 860;
  const profile = Array.isArray(result.tasteProfile) ? result.tasteProfile.slice(0, 6) : [];
  if (profile.length >= 3) {
    const r = y > 690 ? 100 : 124;
    const cy = Math.max(872, y + 76 + r);
    const pt = drawRadar(ctx, profile, W / 2, cy, r, accent);
    notesY = cy + r + 104;
    ctx.fillStyle = INK_DIM;
    ctx.font = `24px ${f.sans}`;
    profile.forEach((p, i) => {
      const [x, ly] = pt(i, r + 40);
      ctx.textAlign = x < W / 2 - 10 ? "right" : x > W / 2 + 10 ? "left" : "center";
      ctx.fillText(t(p.axis), x, ly + 8);
    });
    ctx.textAlign = "center";
  }

  // ── 테이스팅 노트
  if (result.tastingNotes) {
    ctx.fillStyle = INK;
    ctx.font = `27px ${f.serif}`;
    const notes = wrap(ctx, result.tastingNotes, W - 210, notesY > 1120 ? 2 : 3);
    notes.forEach((line, i) => ctx.fillText(line, W / 2, notesY + i * 42));
  }

  // ── 하단 서명
  ctx.strokeStyle = LIGHT ? LINE : "rgba(212,178,120,0.16)";
  ctx.beginPath();
  ctx.moveTo(150, H - 124);
  ctx.lineTo(W - 150, H - 124);
  ctx.stroke();

  ctx.fillStyle = INK_DIM;
  ctx.font = `22px ${f.sans}`;
  ctx.letterSpacing = LIGHT ? "0px" : "4px";
  ctx.fillText(t("AI 소믈리에가 읽은 라벨"), W / 2, H - 80);
  ctx.letterSpacing = "0px";

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png", 0.95));
}
