// 사람별 기록 — 셀러(cellar) · 찍은 기록(sessions) · 취향 문답(preferences)의 주인. 보틀렌즈만 쓴다.
//
// 2026-12-21 전에는 이 셋을 앱을 쓰는 모두가 함께 봤다(로그인이 없었다). 이제 주인(owner)을 적어 제 것만 보인다.
//   회원    회원 번호(m_…) — 어느 기기에서나 같은 셀러 · 기록이 보인다
//   손님    기기마다 준 무작위 쿠키(bl_guest)의 해시(g_…) — 그 기기에서만 보이고, 180일 동안 오지 않으면 저절로 지워진다(expiresAt)
// 로그인하면 손님 기록을 회원 것으로 옮긴다(moveRecords). 탈퇴하면 그 회원의 것을 모두 지운다(deleteRecords).
// 기록을 지우면 거기 붙은 찍은 사진 파일(Cafe24)도 지운다(dropPhotos). 손님 기록이 저절로 지워질 때는 파일이 남는다 — 누구의 것인지는 알 수 없다.
//
// 요청에서 주인을 알아내는 것은 lib/owner.js. 이 파일은 번들러 없이도 읽힌다(Next 것을 부르지 않는다).

import crypto from "node:crypto";
import { getDb } from "./mongodb.js";
import { BOTTLE } from "./appProfile.js";
import { removeScans } from "./ftp.js";

export const GUEST_COOKIE = "bl_guest";
export const GUEST_DAYS = 180;
const DAY = 24 * 3600e3;
const KINDS = ["cellar", "sessions", "preferences"];

export const MAX_SESSIONS = 40; // 한 사람의 찍은 기록 — 최근 것만 남긴다
export const MAX_CELLAR = 300; // 한 사람의 셀러
const MAX_BYTES = 60_000; // 기록 하나의 분석 결과 · 사진 크기(지금까지 가장 큰 것이 32KB)
const ROOM = 40 * 1024 * 1024; // 컬렉션 하나가 이보다 커지면 오래된 손님 기록부터 지운다(무료 DB 512MB 를 다른 앱과 함께 쓴다)

/** 손님 쿠키("열쇠.날짜") → 주인 이름. DB 에는 열쇠를 그대로 두지 않는다 */
export function guestIdOf(cookie) {
  const token = String(cookie || "").split(".")[0];
  return token.length >= 20 ? `g_${crypto.createHash("sha256").update(token).digest("hex").slice(0, 32)}` : null;
}

export const guestExpiry = () => new Date(Date.now() + GUEST_DAYS * DAY);

/** 제 것만 고르는 조건 — 주인을 나누지 않는 앱(me 가 null)은 조건이 없다 */
export const mine = (me) => (me ? { owner: me.id } : {});

/** 새 기록에 찍는 주인 — 손님 것에는 지워질 때도 함께 */
export const ownerStamp = (me) => (me ? { owner: me.id, ...(me.guest ? { expiresAt: guestExpiry() } : {}) } : {});

/** 기록하기에 너무 큰 결과인가 · 너무 큰 사진은 뺀다 — 아무나 부를 수 있는 창구라 크기를 막아 둔다 */
export const tooBig = (result) => Buffer.byteLength(JSON.stringify(result ?? null)) > MAX_BYTES;
export const fitThumb = (thumb) => (typeof thumb === "string" && thumb.length <= MAX_BYTES ? thumb : null);

let indexed = false;
export async function ensureIndexes(db) {
  if (indexed) return;
  indexed = true;
  await Promise.all([
    ...KINDS.map((k) => db.collection(k).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })),
    db.collection("cellar").createIndex({ owner: 1, updatedAt: -1 }),
    db.collection("sessions").createIndex({ owner: 1, createdAt: -1 }),
    db.collection("preferences").createIndex({ owner: 1, category: 1 }),
  ]).catch((e) => {
    indexed = false;
    console.error("[records index]", e.message);
  });
}

/** 손님이 다시 왔다 — 지워질 때를 뒤로 미룬다(하루에 한 번, lib/owner.js) */
export async function touchGuest(db, id) {
  const expiresAt = guestExpiry();
  await Promise.all(KINDS.map((k) => db.collection(k).updateMany({ owner: id }, { $set: { expiresAt } })));
}

/** 손님 기록이 저장 공간을 채우지 않게 — 정한 크기를 넘으면 가장 오래 오지 않은 손님 것부터 십분의 일을 지운다 */
export async function makeRoom(db, kind) {
  const { size = 0, count = 0 } = await db.command({ collStats: kind }).catch(() => ({}));
  if (size < ROOM) return 0;
  const col = db.collection(kind);
  const old = await col.find({ expiresAt: { $gt: new Date(0) } }, { projection: { _id: 1 } }).sort({ expiresAt: 1 }).limit(Math.ceil(count / 10)).toArray();
  if (old.length) await col.deleteMany({ _id: { $in: old.map((d) => d._id) } });
  return old.length;
}

/** 손님 기록을 회원 것으로 — 취향 문답은 주종마다 하나라, 둘 다 있으면 나중에 답한 것을 남긴다. 넘쳐서 지운 기록을 돌려준다(사진 파일을 지우게) */
export async function moveRecords(guestId, memberId) {
  const db = BOTTLE ? await getDb() : null;
  if (!db) return false;
  const keep = { $set: { owner: memberId }, $unset: { expiresAt: "" } };
  const prefs = db.collection("preferences");
  for (const p of await prefs.find({ owner: guestId }).toArray()) {
    const had = await prefs.findOne({ owner: memberId, category: p.category });
    if (had && had.updatedAt >= p.updatedAt) {
      await prefs.deleteOne({ _id: p._id });
      continue;
    }
    if (had) await prefs.deleteOne({ _id: had._id });
    await prefs.updateOne({ _id: p._id }, keep);
  }
  await Promise.all([db.collection("cellar").updateMany({ owner: guestId }, keep), db.collection("sessions").updateMany({ owner: guestId }, keep)]);
  return trimSessions(db, { owner: memberId });
}

/** 최근 40개만 남긴다 — 지운 기록을 돌려준다 */
export async function trimSessions(db, filter) {
  const col = db.collection("sessions");
  const excess = await col.find(filter, { projection: { thumb: 1 } }).sort({ createdAt: -1 }).skip(MAX_SESSIONS).toArray();
  if (excess.length) await col.deleteMany({ _id: { $in: excess.map((d) => d._id) } });
  return excess;
}

/** 지운 기록에 붙어 있던 찍은 사진 파일도 지운다 — 남은 기록이 아직 쓰는 사진은 둔다(찍은 기록을 셀러에 담으면 같은 사진이다) */
export async function dropPhotos(db, docs) {
  const urls = docs.map((d) => d.thumb).filter((u) => typeof u === "string" && u.startsWith("http"));
  if (!BOTTLE || !urls.length) return;
  const used = (await Promise.all(["cellar", "sessions"].map((k) => db.collection(k).distinct("thumb", { thumb: { $in: urls } })))).flat();
  await removeScans(urls.filter((u) => !used.includes(u)));
}

/** 탈퇴 — 그 회원의 셀러 · 기록 · 취향과, 셀러에서 매긴 별점 표, 찍은 사진 파일을 모두 지운다 */
export async function deleteRecords(memberId) {
  const db = BOTTLE ? await getDb() : null;
  if (!db) return;
  const [items, scans] = await Promise.all(["cellar", "sessions"].map((k) => db.collection(k).find({ owner: memberId }, { projection: { thumb: 1 } }).toArray()));
  if (items.length) await db.collection("ratings").deleteMany({ cellarId: { $in: items.map((d) => String(d._id)) } });
  await Promise.all(KINDS.map((k) => db.collection(k).deleteMany({ owner: memberId })));
  await dropPhotos(db, [...items, ...scans]);
}
