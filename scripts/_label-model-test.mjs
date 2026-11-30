// 라벨 판독 모델 비교 — 같은 사진을 모델마다 읽혀, 운영과 같은 길(정확한 이름 → 느슨한 이름)로 카탈로그의 어느 술에
// 이어지는지와 걸린 시간 · 토큰을 본다. 2026-11-30 "사진 분석 정확도가 떨어진다" → Haiku 4.5 를 Opus 5.5 로 올리며 만듦.
//
// DB 는 읽기만 한다(조회수 · 스캔 기록 · 카탈로그에 아무것도 남기지 않는다).
//
// API 없이(사용자 선호 — 토큰을 쓰지 않는다) 대화 속 Claude 가 직접 읽을 때:
//   ... --n 10 --save <폴더>         사진을 01.jpg… 번호로만 저장, 정답은 <폴더>/_answers.json (판독 전에는 열지 않는다)
//   ... --readings <폴더>/readings.json  [{ file, readable, name, vintage, confidence }] 를 운영과 같은 길로 카탈로그에 대 본다
//
// API 로 모델끼리 견줄 때(돈이 든다 — 승인 후):
//   node --env-file=.env.local --import ./scripts/_ext-register.mjs scripts/_label-model-test.mjs --dry
//   ... --n 8 --models claude-haiku-4-5,claude-opus-5-5 --main 2 --main-models claude-opus-5-5
//   ... --photos <폴더>   파일 이름을 정답 술 이름으로 — 클라이언트가 틀렸다고 한 사진을 넣는다
//
// 사진은 앱과 똑같이 줄여 보낸다(긴 변 1280px · JPEG 82%, lib/imageClient.js).
process.env.NEXT_PUBLIC_APP ||= "wine";

const { default: sharp } = await import("sharp");
const { readdirSync, readFileSync, writeFileSync, mkdirSync } = await import("node:fs");
const { join, extname, basename, dirname } = await import("node:path");
const { catalogKey, resolveLabel } = await import("../lib/catalog.js");
const { getDb } = await import("../lib/mongodb.js");

const arg = (k, d = null) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
const DRY = process.argv.includes("--dry");
const N = Number(arg("--n", 8));
const MODELS = arg("--models", "claude-haiku-4-5,claude-opus-5-5").split(",").map((s) => s.trim()).filter(Boolean);
const MAIN = Number(arg("--main", 2));
const MAIN_MODELS = arg("--main-models", "claude-opus-5-5").split(",").map((s) => s.trim()).filter(Boolean);
const PHOTOS = arg("--photos");
const SAVE = arg("--save");
const READINGS = arg("--readings");
const CATEGORY = arg("--category", "wine"); // 사케는 NEXT_PUBLIC_APP=sake 와 함께 — 원어 이름 색인이 앱 범위를 따른다

// $ / 100만 토큰 (입력, 출력) — claude-api 스킬 표 2026-11-03
const PRICE = {
  "claude-haiku-4-5": [1, 5],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-sonnet-5": [2, 10],
  "claude-sonnet-5-5": [2, 10],
  "claude-opus-5-5": [4, 20],
  "claude-opus-5": [5, 25],
};
const cost = (model, inTok, outTok) => {
  const [a, b] = PRICE[model] || [0, 0];
  return (inTok * a + outTok * b) / 1e6;
};

const db = await getDb();
const col = db.collection("catalog");
const proj = { projection: { _id: 1, key: 1, tier: 1, "result.name": 1, "result.vintage": 1, image: 1, "sourceFacts.dailyshot.thumbnail": 1 } };

// ── 운영과 같은 길로 카탈로그 찾기 — app/api/analyze 가 쓰는 lib/catalog.js resolveLabel 그대로(조회수는 올리지 않는다) ──
const HOW = { name: "정확한 이름", original: "원어 이름", loose: "느슨한 이름" };
async function resolveLikeProd(read) {
  if (!(read.readable && read.name && (read.confidence ?? 0) >= 70)) return { via: "본 분석으로", doc: null };
  const found = await resolveLabel(read);
  if (!found) return { via: "본 분석으로", doc: null };
  const doc = await col.findOne({ key: catalogKey(found.name, found.vintage) }, proj);
  if (!doc || doc.tier === "stub") return { via: "본 분석으로", doc: null };
  return { via: "카탈로그", how: HOW[found.how], doc };
}
const same = (a, b) => catalogKey(a || "", "") === catalogKey(b || "", "");
function judge(hit, expectId, expectName) {
  const got = hit.doc?.result?.name || null;
  if (!hit.doc) return { verdict: hit.via, got };
  if (expectId) return { verdict: String(hit.doc._id) === expectId ? "맞음" : same(got, expectName) ? "맞음(다른 빈티지 문서)" : "다른 술", got };
  return { verdict: same(got, expectName) ? "맞음" : "다른 술?", got };
}

// ── 대화 속 Claude 가 읽은 결과를 대 본다 (API 없음) ──
if (READINGS) {
  const readings = JSON.parse(readFileSync(READINGS, "utf8"));
  const answers = JSON.parse(readFileSync(join(dirname(READINGS), "_answers.json"), "utf8"));
  const tally = {};
  for (const r of readings) {
    const a = answers.find((x) => x.file === r.file);
    const hit = await resolveLikeProd(r);
    const { verdict, got } = judge(hit, a?.expectId, a?.expectName);
    tally[verdict] = (tally[verdict] || 0) + 1;
    console.log(`${r.file}  정답: ${a?.expectName}\n      읽음: ${r.readable ? `${r.name}${r.original ? ` / ${r.original}` : ""} ${r.vintage || ""} (확신 ${r.confidence})` : `못 읽음 (확신 ${r.confidence})`} → ${verdict}${hit.how ? ` · ${hit.how}` : ""}${got && !verdict.startsWith("맞음") ? ` (이어진 술: ${got})` : ""}`);
  }
  console.log("\n" + Object.entries(tally).map(([k, v]) => `${k} ${v}`).join(" · ") + ` / ${readings.length}장`);
  process.exit(0);
}

// ── 시험 사진 ──
async function prep(buf) {
  const img = sharp(buf).rotate().resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 });
  const out = await img.toBuffer({ resolveWithObject: true });
  return { base64: out.data.toString("base64"), w: out.info.width, h: out.info.height, kb: Math.round(out.data.length / 1024) };
}

const cases = [];
if (PHOTOS) {
  for (const f of readdirSync(PHOTOS).filter((f) => /\.(jpe?g|png|webp|heic)$/i.test(f))) {
    cases.push({ expectName: basename(f, extname(f)), expectId: null, ...(await prep(readFileSync(join(PHOTOS, f)))) });
  }
} else {
  // 카탈로그 사진(image)은 190px 남짓한 오려 낸 병이라 라벨 글자가 안 읽힌다 — 판매처 원본 썸네일(600~782px)을 먼저 쓴다.
  // 그래도 휴대폰으로 찍은 라벨보다 작다. 정확도는 --photos 로 실제 사진을 넣어 봐야 안다.
  const docs = await col
    .aggregate([{ $match: { category: CATEGORY, tier: { $ne: "stub" }, "sourceFacts.dailyshot.thumbnail": { $type: "string", $regex: "^https?://" } } }, { $sample: { size: N } }, { $project: proj.projection }])
    .toArray();
  for (const d of docs) {
    try {
      const res = await fetch(d.sourceFacts?.dailyshot?.thumbnail || d.image);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      cases.push({ expectName: d.result?.name, expectId: String(d._id), ...(await prep(Buffer.from(await res.arrayBuffer()))) });
    } catch (e) {
      console.log(`  사진 못 받음 (${e.message})`); // 이름은 찍지 않는다 — --save 때 정답이 미리 보이면 안 된다
    }
  }
}

// 번호로만 저장 — 읽는 쪽이 정답을 모른 채 보게 한다
if (SAVE) {
  mkdirSync(SAVE, { recursive: true });
  const key = cases.map((c, i) => {
    const file = `${String(i + 1).padStart(2, "0")}.jpg`;
    writeFileSync(join(SAVE, file), Buffer.from(c.base64, "base64"));
    return { file, expectName: c.expectName, expectId: c.expectId, size: `${c.w}x${c.h}` };
  });
  writeFileSync(join(SAVE, "_answers.json"), JSON.stringify(key, null, 1));
  console.log(`사진 ${key.length}장 저장 (${key.map((k) => `${k.file} ${k.size}`).join(", ")}) · 정답은 _answers.json · API 는 부르지 않았다`);
  process.exit(0);
}

const estIn = (c) => Math.round((c.w * c.h) / 750) + 300;
console.log(`사진 ${cases.length}장 · 판독 모델 ${MODELS.join(", ")} · 본 분석 ${Math.min(MAIN, cases.length)}장 × ${MAIN_MODELS.join(", ")}`);
for (const c of cases) console.log(`  - ${c.expectName}  (${c.w}×${c.h}, ${c.kb}KB, 입력 약 ${estIn(c)} 토큰)`);
const calls = cases.length * MODELS.length + Math.min(MAIN, cases.length) * MAIN_MODELS.length;
const guess =
  cases.reduce((s, c) => s + MODELS.reduce((t, m) => t + cost(m, estIn(c), m.includes("haiku-4") ? 100 : 500), 0), 0) +
  cases.slice(0, MAIN).reduce((s, c) => s + MAIN_MODELS.reduce((t, m) => t + cost(m, estIn(c) + 4000, 4500), 0), 0);
console.log(`API 호출 ${calls}회 · 예상 비용 약 $${guess.toFixed(2)}`);
if (DRY) {
  console.log("미리보기만 했습니다(--dry). API 는 부르지 않았습니다.");
  process.exit(0);
}

// ── 여기부터 API 호출 (돈이 든다) ──
const { identifyLabel } = await import("../lib/identify.js");
const { callClaude } = await import("../lib/claude.js");

const rows = [];
for (const c of cases) {
  for (const m of MODELS) {
    process.env.IDENTIFY_MODEL = m;
    const t0 = Date.now();
    let read, err = null;
    try {
      read = await identifyLabel(c.base64);
    } catch (e) {
      err = e.message;
    }
    const ms = Date.now() - t0;
    const hit = read ? await resolveLikeProd(read) : { via: "실패", doc: null };
    const { verdict, got } = judge(hit, c.expectId, c.expectName);
    const u = read?.usage || { inputTokens: 0, outputTokens: 0 };
    rows.push({ model: m, verdict, ms, in: u.inputTokens, out: u.outputTokens });
    console.log(`[${m}] ${c.expectName}\n    읽음: ${read ? `${read.name} ${read.vintage || ""} (확신 ${read.confidence})` : `오류 ${err}`} → ${verdict}${got && verdict !== "맞음" ? ` (${got})` : ""} · ${(ms / 1000).toFixed(1)}초 · ${u.inputTokens}+${u.outputTokens} 토큰`);
  }
}

console.log("\n── 판독 요약 ──");
for (const m of MODELS) {
  const r = rows.filter((x) => x.model === m);
  const by = (v) => r.filter((x) => x.verdict.startsWith(v)).length;
  const avg = (k) => Math.round(r.reduce((s, x) => s + x[k], 0) / (r.length || 1));
  const usd = r.reduce((s, x) => s + cost(m, x.in, x.out), 0) / (r.length || 1);
  console.log(`${m}: 맞음 ${by("맞음")} · 다른 술 ${by("다른 술")} · 본 분석으로 ${by("본 분석으로")} · 실패 ${by("실패")} / ${r.length}장 | 평균 ${(avg("ms") / 1000).toFixed(1)}초 · ${avg("in")}+${avg("out")} 토큰 · 장당 $${usd.toFixed(4)}`);
}

// ── 본 분석(카탈로그에 없을 때) — 걸린 시간 ──
if (MAIN > 0) console.log("\n── 본 분석 ──");
for (const c of cases.slice(0, MAIN)) {
  for (const m of MAIN_MODELS) {
    process.env.CLAUDE_MODEL = m;
    const t0 = Date.now();
    try {
      const { result, usage } = await callClaude({ image: c.base64 });
      const ms = Date.now() - t0;
      console.log(`[${m}] ${c.expectName}\n    → ${result?.name || "(이름 없음)"} · 확신 ${result?.confidence ?? "-"} · ${(ms / 1000).toFixed(1)}초 · ${usage.inputTokens}+${usage.outputTokens} 토큰 · $${cost(m, usage.inputTokens, usage.outputTokens).toFixed(3)}`);
    } catch (e) {
      console.log(`[${m}] ${c.expectName} → 오류 ${e.message} (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
    }
  }
}
process.exit(0);
