// 사케 일본 가격 · 구매처를 카탈로그에 넣는다. 기본은 미리보기, --apply 로 실제로 쓴다.
//
//   node --env-file=.env.local scripts/japan-apply.mjs [--apply]
//
// 읽는 곳: data/research/_work/cloud/{jp,jr}-*.json, data/research/_work/out/cp-*.json 의 japan
// 쓰는 곳: catalog.sourceFacts.japan (result 는 건드리지 않는다)
// 같은 술이 여럿이면 재조사(jr) > 술 조사(cp) > 1차(jp) 순서로, 가격이 있는 쪽을 먼저 쓴다.
// 걸러내는 것: 주소가 없는 값, 말이 안 되는 금액, 카탈로그에 없는 이름.
import { MongoClient } from "mongodb";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const APPLY = process.argv.includes("--apply");
const CLOUD = "data/research/_work/cloud";
const OUT = "data/research/_work/out";
const http = (u) => /^https?:\/\//i.test(String(u || ""));
const SEEN = "2026-11-04";

function cleanPrices(list, drop) {
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    const yen = Number(p?.yen), ml = Number(p?.volumeMl);
    if (!http(p?.url)) { drop.noUrl++; continue; }
    if (!Number.isFinite(yen) || yen < 300 || yen > 300000) { drop.badYen++; continue; }
    if (!Number.isFinite(ml) || ml < 100 || ml > 5000) { drop.badMl++; continue; }
    out.push({
      volumeMl: ml, yen: Math.round(yen),
      taxIncluded: p.taxIncluded === true ? true : p.taxIncluded === false ? false : null,
      kind: p.kind === "msrp" ? "msrp" : "retail",
      seller: String(p.seller || "").slice(0, 80), url: p.url, seenAt: String(p.seenAt || SEEN).slice(0, 10),
    });
  }
  return out.slice(0, 3);
}
function cleanBuy(list, drop) {
  const out = [];
  for (const b of Array.isArray(list) ? list : []) {
    if (!http(b?.url)) { drop.noUrl++; continue; }
    out.push({ site: String(b.site || "").slice(0, 60), url: b.url, inStock: b.inStock === true ? true : b.inStock === false ? false : null });
  }
  return out.slice(0, 3);
}

const drop = { noUrl: 0, badYen: 0, badMl: 0 };
const merged = new Map();
function take(name, e, from) {
  const row = {
    nameJa: e.nameJa ? String(e.nameJa).slice(0, 120) : null,
    breweryJa: e.breweryJa ? String(e.breweryJa).slice(0, 80) : null,
    prices: cleanPrices(e.prices, drop), buy: cleanBuy(e.buy, drop),
    matchNote: String(e.matchNote || "").slice(0, 200), from,
  };
  const prev = merged.get(name);
  if (!prev) { merged.set(name, row); return; }
  merged.set(name, {
    nameJa: row.nameJa || prev.nameJa,
    breweryJa: row.breweryJa || prev.breweryJa,
    prices: row.prices.length ? row.prices : prev.prices,
    buy: row.buy.length ? row.buy : prev.buy,
    matchNote: row.prices.length ? row.matchNote : prev.matchNote || row.matchNote,
    from: row.prices.length ? from : prev.from,
  });
}
const read = (dir, re) => (existsSync(dir) ? readdirSync(dir).filter((f) => re.test(f)).sort() : []).flatMap((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")).entries || []);
for (const e of read(CLOUD, /^jp-\d+\.json$/)) if (e?.name) take(e.name, e, "jp");
for (const e of read(OUT, /^cp-\d+\.json$/)) if (e?.name && e.japan) take(e.name, e.japan, "cp");
for (const e of read(CLOUD, /^jr-\d+\.json$/)) if (e?.name) take(e.name, e, "jr");

const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
await client.connect();
const col = client.db(process.env.MONGODB_DB || "winelens").collection("catalog");
const names = [...merged.keys()];
const docs = await col.find({ name: { $in: names } }, { projection: { name: 1, category: 1, "sourceFacts.japan": 1 } }).toArray();
const byName = new Map(docs.map((d) => [d.name, d]));

const missing = names.filter((n) => !byName.has(n));
const useful = names.filter((n) => byName.has(n) && (merged.get(n).prices.length || merged.get(n).buy.length || merged.get(n).nameJa));
const priced = useful.filter((n) => merged.get(n).prices.length);
const buy = useful.filter((n) => merged.get(n).buy.length);
const ja = useful.filter((n) => merged.get(n).nameJa);
const notSake = useful.filter((n) => byName.get(n).category !== "sake");
const yens = priced.map((n) => { const p = merged.get(n).prices.find((x) => x.volumeMl === 720) || merged.get(n).prices[0]; return (p.yen / p.volumeMl) * 720; }).sort((a, b) => a - b);

console.log(`대상 ${names.length}종 → 넣을 것 ${useful.length}종 · 가격 ${priced.length} · 구매처 ${buy.length} · 일본어 이름 ${ja.length}`);
console.log(`걸러낸 값 ${JSON.stringify(drop)} · 카탈로그에 없는 이름 ${missing.length}${missing.length ? `: ${missing.slice(0, 5).join(" / ")}` : ""} · 사케 아닌 것 ${notSake.length}`);
if (yens.length) console.log(`720ml 환산 가운데 값 ¥${Math.round(yens[yens.length >> 1]).toLocaleString()} · 최저 ¥${Math.round(yens[0]).toLocaleString()} · 최고 ¥${Math.round(yens[yens.length - 1]).toLocaleString()}`);
console.log("예:");
for (const n of priced.slice(0, 8)) { const r = merged.get(n), p = r.prices[0]; console.log(`  ${n} → ${r.nameJa} ¥${p.yen.toLocaleString()} ${p.volumeMl}ml (${p.kind}, ${r.from}, ${p.seller})`); }

if (!APPLY) { console.log("\n미리보기만 했습니다. 실제로 쓰려면 --apply"); await client.close(); process.exit(0); }

mkdirSync("data/backup", { recursive: true });
const backup = `data/backup/japan-apply-${new Date().toISOString().slice(0, 10)}.json`;
if (!existsSync(backup)) writeFileSync(backup, JSON.stringify(docs.map((d) => ({ name: d.name, japan: d.sourceFacts?.japan ?? null }))), "utf8");
const at = new Date();
const ops = useful.filter((n) => byName.get(n).category === "sake").map((n) => {
  const { from, ...r } = merged.get(n);
  return { updateOne: { filter: { _id: byName.get(n)._id }, update: { $set: { "sourceFacts.japan": { ...r, by: "web-research", from, at } } } } };
});
const res = await col.bulkWrite(ops, { ordered: false });
console.log(`적었습니다 — ${res.modifiedCount}종 · 백업 ${backup}`);
await client.close();
process.exit(0);
