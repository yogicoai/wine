// 클라우드 세션 조사 묶음 — 이야기가 빈 인기 술을 데일리샷 후기 수 순서로 묶어 작업 저장소에 쓴다.
//
//   node --env-file=.env.local scripts/cloud-pack.mjs --out "C:/Users/Yogibo Design/lead/in" [--min 1] [--batch 4] [--prefix cp] [--dry]
//
// DB 는 읽기만 한다. 클라우드 세션은 DB 에 붙지 않는다 — 결과 파일을 가져와 research-apply 로 넣는다.
//
// research-pack 과 다른 점
//   · 후기 수를 데일리샷 색인(dailyshot.reviews)에서 읽는다. 새로 넣은 술은 sourceFacts 에 후기 수가 없다.
//   · 앞선 조사에 결과가 있는 이름은 뺀다 — 같은 술에 두 번 돈을 쓰지 않게. 아직 DB 에 안 들어간 결과는 따로 알려 준다.
//   · research-apply 는 이름으로 문서를 찾으므로, 이름이 겹치는 술은 뺀다.
import { MongoClient } from "mongodb";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg("--out");
const MIN = Number(arg("--min", 1));
const BATCH = Number(arg("--batch", 4));
const PREFIX = arg("--prefix", "cp");
const DRY = process.argv.includes("--dry");
const CATS = String(arg("--cats", "whisky,sake,wine")).split(",");
const RESULTS = "data/research/_work/out";
if (!OUT && !DRY) throw new Error("--out 이 필요합니다");

const empty = (v) => v == null || v === "" || (Array.isArray(v) && !v.length);
const clip = (s, n) => { const t = String(s ?? "").trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };

const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
await client.connect();
const db = client.db(process.env.MONGODB_DB || "winelens");
const col = db.collection("catalog");

const idx = await db.collection("dailyshot").find({}, { projection: { id: 1, reviews: 1 } }).toArray();
const reviews = new Map(idx.map((d) => [Number(d.id), Number(d.reviews) || 0]));

// 이름 겹침 — research-apply 가 findOne({ name }) 로 찾는다
const dupes = await col.aggregate([{ $group: { _id: "$name", n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }]).toArray();
const dupeNames = new Set(dupes.map((d) => d._id));

// 앞선 조사 결과에 있는 이름
const seen = new Map();
for (const f of existsSync(RESULTS) ? readdirSync(RESULTS).filter((x) => x.endsWith(".json")) : []) {
  try {
    const d = JSON.parse(readFileSync(`${RESULTS}/${f}`, "utf8"));
    for (const e of d.entries || []) if (e?.name) seen.set(e.name, { status: e.status, file: f, hasStory: !empty(e.result?.story) });
  } catch { /* 깨진 파일은 없는 것으로 본다 */ }
}

const docs = await col.find(
  { category: { $in: CATS }, notDrink: { $ne: true }, dupeOf: { $in: [null, ""] } },
  { projection: { name: 1, category: 1, tier: 1, source: 1, priceBand: 1, result: 1, sakenowa: 1, "sourceFacts.dailyshot": 1, "sourceFacts.sakenowa": 1, "verified.at": 1 } },
).toArray();

const DROP = new Set(["i18n", "found", "searchKeyword", "tasteProfile", "tier", "tasteEstimated"]);
const trimResult = (r) => Object.fromEntries(Object.entries(r || {}).filter(([k, v]) => !DROP.has(k) && v != null && v !== ""));
function trimDs(d, n) {
  if (!d) return null;
  const out = {
    name: d.name, url: d.url, enName: d.enName, facts: d.facts, information: d.information,
    categoryName: d.categoryName, subcategoryName: d.subcategoryName,
    tastingNotes: d.tastingNotes, pairingFoods: d.pairingFoods, supplier: d.supplier, reviewCount: n,
  };
  if (Array.isArray(d.comments) && d.comments.length) out.sellerNotes = d.comments.slice(0, 3).map((c) => clip(c.text, 300));
  if (d.vivino && JSON.stringify(d.vivino).length <= 300) out.vivino = d.vivino;
  return out;
}

// さけのわ 와 이어져 있으면 일본어 브랜드 · 양조장 이름을 준다 — 일본 가격을 찾는 출발점이다.
function japanHint(d) {
  const sk = d.result?.sakenowa || d.sakenowa || d.sourceFacts?.sakenowa;
  return sk ? { brandJa: sk.brand ?? null, breweryJa: sk.brewery ?? null } : null;
}

const stat = { listedNoStory: 0, verifiedNoStory: 0, dupeName: 0, inResults: 0, unappliedWithStory: 0, belowMin: 0 };
const unapplied = [];
const rows = [];
for (const d of docs) {
  const ds = d.sourceFacts?.dailyshot;
  if (d.tier === "stub" && !ds?.id && d.source !== "sakenowa") continue;   // 이름만 있는 옛 색인은 목록에 안 보인다
  if (!empty(d.result?.story)) continue;
  stat.listedNoStory++;
  const n = reviews.get(Number(ds?.id)) ?? 0;
  if (n < MIN) { stat.belowMin++; continue; }
  if (d.verified?.at) { stat.verifiedNoStory++; continue; }
  if (dupeNames.has(d.name)) { stat.dupeName++; continue; }
  const prev = seen.get(d.name);
  if (prev) {
    stat.inResults++;
    if (prev.hasStory) { stat.unappliedWithStory++; unapplied.push(`${d.name} (${prev.file})`); }
    continue;
  }
  rows.push({ d, n });
}
rows.sort((a, b) => b.n - a.n || a.d.name.localeCompare(b.d.name, "ko"));

const tier = (t) => rows.filter((r) => r.n >= t).length;
const byCat = (t) => CATS.map((c) => `${c} ${rows.filter((r) => r.n >= t && r.d.category === c).length}`).join(" · ");
console.log(`목록에 있고 이야기 없음 ${stat.listedNoStory}종 — 후기 ${MIN} 미만 ${stat.belowMin} · 조사했으나 이야기 못 씀 ${stat.verifiedNoStory} · 이름 겹침 ${stat.dupeName} · 앞선 결과 있음 ${stat.inResults}`);
if (unapplied.length) console.log(`  이야기를 쓴 결과가 있는데 DB 에 없는 술 ${unapplied.length}종: ${unapplied.slice(0, 8).join(" / ")}${unapplied.length > 8 ? " …" : ""}`);
console.log(`묶을 술 ${rows.length}종 = ${Math.ceil(rows.length / BATCH)}묶음`);
for (const t of [100, 50, 10, 5, 1]) console.log(`  후기 ${t}+ : ${tier(t)}종 (${Math.ceil(tier(t) / BATCH)}묶음) — ${byCat(t)}`);
console.log("맨 위:", rows.slice(0, 6).map((r) => `${r.d.name}(${r.n})`).join(" · "));

// --jp : 이야기는 이미 있는 사케의 일본 가격 · 구매처만 묻는 묶음 (rules/jp.md). 이야기 없는 사케는 cp 묶음에서 함께 묻는다.
if (process.argv.includes("--jp")) {
  const jpBatch = Number(arg("--jp-batch", 6));
  const sake = docs
    .filter((d) => d.category === "sake" && !empty(d.result?.story) && d.sourceFacts?.dailyshot?.id)
    .map((d) => ({ d, n: reviews.get(Number(d.sourceFacts.dailyshot.id)) ?? 0 }))
    .filter((r) => r.n >= MIN && !dupeNames.has(r.d.name))
    .sort((a, b) => b.n - a.n || a.d.name.localeCompare(b.d.name, "ko"));
  console.log(`\n일본 가격 묶음 — 이야기 있는 사케 후기 ${MIN}+ ${sake.length}종 = ${Math.ceil(sake.length / jpBatch)}묶음`);
  if (!DRY) {
    mkdirSync(OUT, { recursive: true });
    let files = 0;
    for (let i = 0; i < sake.length; i += jpBatch) {
      const items = sake.slice(i, i + jpBatch).map(({ d, n }) => {
        const ds = d.sourceFacts.dailyshot;
        const hint = japanHint(d);
        return {
          name: d.name, enName: ds.enName ?? null, dailyshotName: ds.name ?? null, facts: ds.facts ?? null, reviewCount: n,
          brandJa: hint?.brandJa ?? null, breweryJa: hint?.breweryJa ?? null, producer: d.result?.producer ?? null,
        };
      });
      files++;
      writeFileSync(`${OUT}/jp-${String(files).padStart(3, "0")}.json`, JSON.stringify(items, null, 1), "utf8");
    }
    console.log(`입력 파일 ${files}개 → ${OUT}`);
  }
  await client.close();
  process.exit(0);
}

if (!DRY) {
  mkdirSync(OUT, { recursive: true });
  let files = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const items = rows.slice(i, i + BATCH).map(({ d, n }) => ({
      name: d.name,
      category: d.category,
      priceBand: d.priceBand ?? null,
      current: trimResult(d.result),
      dailyshot: trimDs(d.sourceFacts?.dailyshot, n),
      ...(d.category === "sake" ? { japan: japanHint(d) } : {}),
    }));
    files++;
    writeFileSync(`${OUT}/${PREFIX}-${String(files).padStart(3, "0")}.json`, JSON.stringify(items, null, 1), "utf8");
  }
  console.log(`입력 파일 ${files}개 → ${OUT}`);
}

await client.close();
process.exit(0);
