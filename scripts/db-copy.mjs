// DB 를 다른 클러스터로, 또는 같은 클러스터 안에서 다른 이름으로 복사한다. 원본은 읽기만 한다.
//
//   node --env-file=.env.local scripts/db-copy.mjs --to-env "<대상 .env 경로>" [--db winelens] [--apply]
//   node --env-file=.env.local scripts/db-copy.mjs --db winelens --to-db bottle --only catalog,dailyshot [--apply]
//
// 원본: 이 저장소 .env.local 의 MONGODB_URI · MONGODB_DB
// 대상: --to-env 파일의 MONGODB_URI (없으면 원본과 같은 클러스터) · --to-db 이름(없으면 원본과 같은 이름)
// --only : 적은 컬렉션만. 보틀렌즈는 술 자료 둘만 옮기고 셀러 · 기록은 빈 채로 시작했다(2026-12-21)
// 복사할 컬렉션이 대상에 이미 있고 문서가 들어 있으면 멈춘다 — 덮어쓰지 않는다.
// 컬렉션마다 인덱스를 먼저 만들고 문서를 1,000건씩 넣은 뒤 건수를 맞춰 본다.
// 주소와 비밀번호는 화면에 찍지 않는다.
import { MongoClient } from "mongodb";
import { readFileSync } from "node:fs";

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const APPLY = process.argv.includes("--apply");
const toEnv = arg("--to-env");
const toDb = arg("--to-db");
const ONLY = (arg("--only") || "").split(",").map((s) => s.trim()).filter(Boolean);
if (!toEnv && !toDb) throw new Error("--to-env 나 --to-db 가 필요합니다");
const env = !toEnv ? process.env : Object.fromEntries(readFileSync(toEnv, "utf8").split(/\r?\n/).map((l) => l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]));
const TARGET_URI = env.MONGODB_URI || env.MONGODB_URL;
if (!TARGET_URI) throw new Error("대상 주소가 없습니다");
const NAME = arg("--db", process.env.MONGODB_DB || "winelens");
const TO = toDb || NAME;
const host = (u) => (u.match(/@([^/?]+)/) || [])[1]?.split(",")[0] || "?";
if (host(TARGET_URI) === host(process.env.MONGODB_URI) && TO === NAME) throw new Error("원본과 대상이 같습니다");
console.log(`원본 ${host(process.env.MONGODB_URI)} / ${NAME} → 대상 ${host(TARGET_URI)} / ${TO}${ONLY.length ? ` · ${ONLY.join(", ")} 만` : ""}`);

const src = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
const dst = new MongoClient(TARGET_URI, { serverSelectionTimeoutMS: 20000 });
await src.connect();
await dst.connect();
const sdb = src.db(NAME);
const ddb = dst.db(TO);

const cols = (await sdb.listCollections({}, { nameOnly: false }).toArray()).filter((c) => c.type !== "view" && !c.name.startsWith("system.") && (!ONLY.length || ONLY.includes(c.name)));
const missing = ONLY.filter((n) => !cols.some((c) => c.name === n));
if (missing.length) throw new Error(`원본에 없는 컬렉션: ${missing.join(", ")}`);

// --sync : 이미 복사한 대상을 원본과 똑같이 맞춘다(전환 직전에 한 번). 바뀐 문서만 바꾸고, 원본에서 사라진 문서는 지운다.
// 전환한 뒤에는 돌리지 않는다 — 새 쪽에 생긴 기록을 옛 값으로 덮게 된다.
if (process.argv.includes("--sync")) {
  // 다른 이름으로 복사한 DB(보틀렌즈의 bottle)는 새 앱이 제 기록을 쌓는 곳이라, 맞추면 그 기록이 지워진다
  if (TO !== NAME) { console.log("--sync 는 같은 이름으로 옮길 때만 쓴다"); process.exit(1); }
  if (!APPLY) { console.log("--sync 는 --apply 와 함께 쓴다"); process.exit(1); }
  const t0 = Date.now();
  for (const c of cols) {
    const s = sdb.collection(c.name);
    await ddb.createCollection(c.name).catch(() => {});
    const d = ddb.collection(c.name);
    const ids = new Set();
    let ops = [], changed = 0, added = 0;
    const flush = async () => { if (!ops.length) return; const r = await d.bulkWrite(ops, { ordered: false }); changed += r.modifiedCount; added += r.upsertedCount; ops = []; };
    for await (const doc of s.find({}, { batchSize: 1000 })) {
      ids.add(String(doc._id));
      ops.push({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } });
      if (ops.length === 1000) await flush();
    }
    await flush();
    const extra = [];
    for await (const doc of d.find({}, { projection: { _id: 1 } })) if (!ids.has(String(doc._id))) extra.push(doc._id);
    if (extra.length) await d.deleteMany({ _id: { $in: extra } });
    const [a, b] = [await s.countDocuments(), await d.countDocuments()];
    console.log(`  ${c.name}: 바뀜 ${changed} · 새로 ${added} · 지움 ${extra.length} → ${b}/${a}건 ${a === b ? "맞음" : "다름!"}`);
  }
  console.log(`맞추기 끝 · ${Math.round((Date.now() - t0) / 1000)}초 · ${new Date().toLocaleString("ko-KR")}`);
  await src.close(); await dst.close(); process.exit(0);
}

const existing = (await ddb.listCollections({}, { nameOnly: true }).toArray()).filter((c) => cols.some((x) => x.name === c.name));
let busy = 0;
for (const c of existing) busy += await ddb.collection(c.name).estimatedDocumentCount();
if (busy > 0) {
  console.log(`대상 ${TO} 에 이미 문서 ${busy}건이 들어 있습니다(${existing.map((c) => c.name).join(", ")}). 덮어쓰지 않고 멈춥니다.`);
  await src.close(); await dst.close(); process.exit(1);
}

let total = 0;
for (const c of cols) total += await sdb.collection(c.name).estimatedDocumentCount();
console.log(`컬렉션 ${cols.length}개 · 문서 약 ${total}건`);
if (!APPLY) { console.log("미리보기만 했습니다. 복사하려면 --apply"); await src.close(); await dst.close(); process.exit(0); }

const t0 = Date.now();
const report = [];
for (const c of cols) {
  const s = sdb.collection(c.name);
  await ddb.createCollection(c.name).catch(() => {});
  const d = ddb.collection(c.name);
  const idx = (await s.indexes()).filter((i) => i.name !== "_id_");
  if (idx.length) {
    await d.createIndexes(idx.map(({ v, ns, ...rest }) => rest));
  }
  let batch = [];
  let n = 0;
  for await (const doc of s.find({}, { batchSize: 1000 })) {
    batch.push(doc);
    if (batch.length === 1000) { await d.insertMany(batch, { ordered: false }); n += batch.length; batch = []; }
  }
  if (batch.length) { await d.insertMany(batch, { ordered: false }); n += batch.length; }
  const [a, b] = [await s.countDocuments(), await d.countDocuments()];
  report.push({ name: c.name, src: a, dst: b, idx: idx.length, ok: a === b });
  console.log(`  ${c.name}: ${b}/${a}건 · 인덱스 ${idx.length}개 ${a === b ? "맞음" : "다름!"}`);
}

// 표본 대조 — 컬렉션마다 문서 몇 개를 통째로 비교한다
let picked = 0, same = 0;
for (const c of cols) {
  const sample = await sdb.collection(c.name).aggregate([{ $sample: { size: 20 } }]).toArray();
  const others = new Map((await ddb.collection(c.name).find({ _id: { $in: sample.map((d) => d._id) } }).toArray()).map((d) => [String(d._id), JSON.stringify(d)]));
  picked += sample.length;
  for (const doc of sample) if (others.get(String(doc._id)) === JSON.stringify(doc)) same++;
}
const st = await ddb.command({ dbStats: 1 });
console.log(`\n표본 ${picked}건 중 ${same}건 동일 · 대상 DB 저장 ${(st.storageSize / 1048576).toFixed(1)}MB + 인덱스 ${(st.indexSize / 1048576).toFixed(1)}MB · ${Math.round((Date.now() - t0) / 1000)}초`);
console.log(report.every((r) => r.ok) && same === picked ? "복사 완료 — 건수와 표본이 모두 맞습니다." : "확인 필요 — 맞지 않는 곳이 있습니다.");
await src.close();
await dst.close();
process.exit(0);
