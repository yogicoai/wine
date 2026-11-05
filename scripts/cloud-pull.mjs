// 클라우드 세션 결과를 작업 저장소(yogicoai/lead)의 모든 브랜치에서 가져온다. DB 는 건드리지 않는다.
//
//   GCM_INTERACTIVE=never node scripts/cloud-pull.mjs [--lead "C:/Users/Yogibo Design/lead"]
//
// 술 조사(cp-*)는 research-apply 가 읽는 data/research/_work/out 으로,
// 나머지(cf · jp · jr · dc · hf · pl)는 data/research/_work/cloud 로 받는다. 둘 다 저장소에 올리지 않는 폴더다.
// 같은 묶음이 여러 브랜치에 있으면 항목이 더 많은 쪽, 같으면 더 늦게 커밋한 쪽을 쓴다.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const LEAD = arg("--lead", "C:/Users/Yogibo Design/lead");
const OUT = "data/research/_work/out";
const CLOUD = "data/research/_work/cloud";
mkdirSync(OUT, { recursive: true });
mkdirSync(CLOUD, { recursive: true });

const git = (...a) => execFileSync("git", ["-C", LEAD, ...a], { encoding: "utf8", maxBuffer: 1 << 28 });
const branches = git("for-each-ref", "--format=%(refname:short)", "refs/remotes/origin").trim().split("\n").filter((b) => b && b !== "origin" && !b.endsWith("/HEAD") && !b.endsWith("/main"));

const itemCount = (j) => (Array.isArray(j) ? j.length : (j.entries || j.references || j.plans || j.findings || []).length);
const best = new Map();
const dupes = [];
const broken = [];
for (const b of branches) {
  let list = "";
  try { list = git("ls-tree", "--name-only", b, "out/"); } catch { continue; }
  for (const f of list.trim().split("\n")) {
    if (!f.endsWith(".json")) continue;
    const raw = git("show", `${b}:${f}`);
    let j;
    try { j = JSON.parse(raw); } catch { broken.push(`${b}:${f}`); continue; }
    const at = Number(git("log", "-1", "--format=%ct", b, "--", f).trim()) || 0;
    const body = git("log", "-1", "--format=%b", b, "--", f);
    const model = (body.match(/Claude (Opus|Sonnet|Haiku|Fable) [0-9.]+/) || [""])[0];
    const row = { b, f, raw, n: itemCount(j), at, model };
    const prev = best.get(f);
    if (prev) dupes.push(`${f.replace("out/", "")}: ${prev.b.replace("origin/claude/", "")}(${prev.n}건 ${prev.model}) / ${b.replace("origin/claude/", "")}(${row.n}건 ${row.model})`);
    if (!prev || row.n > prev.n || (row.n === prev.n && row.at > prev.at)) best.set(f, row);
  }
}

const stat = {};
const models = {};
for (const [f, r] of best) {
  const name = f.replace("out/", "");
  const kind = name.split("-")[0];
  writeFileSync(`${kind === "cp" ? OUT : CLOUD}/${name}`, r.raw, "utf8");
  stat[kind] = stat[kind] || { files: 0, items: 0 };
  stat[kind].files++;
  stat[kind].items += r.n;
  const k = `${kind} ${r.model || "모름"}`;
  models[k] = (models[k] || 0) + 1;
}
console.log("받은 결과:", JSON.stringify(stat));
console.log("모델:", JSON.stringify(models));
if (dupes.length) console.log(`여러 브랜치에 있던 묶음 ${dupes.length}개:\n  ${dupes.slice(0, 30).join("\n  ")}`);
if (broken.length) console.log(`깨진 파일 ${broken.length}개: ${broken.join(", ")}`);
