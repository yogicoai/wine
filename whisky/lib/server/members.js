// 회원 — 서버 저장(members 컬렉션). 칸 정의는 whisky/member-data.md.
//
// 회원은 카카오 로그인 → 약관 동의 → 만 19세 본인인증을 모두 지난 사람만 된다(signups.js). 로그인 상태는 쿠키 세션이다(session.js).
// 한 사람은 회원 하나 — 로그인 계정(logins)도, 본인인증이 준 중복 가입 확인값(ciHash)도 두 회원에 걸리지 않게 색인으로 막는다.
// 상태: active(이용 중) · suspended(어드민이 이용 정지). 탈퇴하면 문서를 지운다(개인정보를 남기지 않는다).
// 2026-12-21 전의 시연용 회원(verifiedBy "demo")은 태어난 해를 적기만 한 것이라 로그인할 길이 없다 — 관리 화면에서만 보인다.

import crypto from "node:crypto";
import { getDb } from "./db.js";
import { AVATARS, NICK, STRENGTHS } from "../member.js";
import { MOODS } from "../look.js";
import { liveVersions } from "./legal.js";
import { deletePostsOf } from "./board.js";
import { endSessionsOf } from "./session.js";
import { deleteRecords } from "../../../lib/records.js";

export const consentVersions = async () => {
  const live = await liveVersions();
  return { terms: live.terms, privacy: live.privacy };
};

let indexed = false;
async function members() {
  const col = (await getDb()).collection("members");
  if (!indexed) {
    // 겹치는 회원을 막는 색인이라 만들어진 것을 보고 넘어간다(이미 있으면 바로 끝난다)
    await Promise.all([
      col.createIndex({ logins: 1 }, { unique: true, partialFilterExpression: { logins: { $exists: true } } }),
      col.createIndex({ ciHash: 1 }, { unique: true, partialFilterExpression: { ciHash: { $type: "string" } } }),
    ]);
    indexed = true;
  }
  return col;
}

export class InputError extends Error {}

/** 화면·어드민에 내보낼 모양 — 계정 고유 번호 · 중복 가입 확인값은 빼고(tokenHash 는 시연 때의 것) */
export function publicMember(m) {
  if (!m) return null;
  const { _id, tokenHash, logins, ciHash, ...rest } = m;
  return { id: _id, ...rest };
}

/** 고칠 수 있는 칸만 골라 확인한다 — 닉네임 · 프로필 색 · 취향 */
function profile(input) {
  const out = {};
  if (input.nickname !== undefined) {
    const nick = String(input.nickname).replace(/\s+/g, " ").trim();
    if (nick.length < NICK.min || nick.length > NICK.max) throw new InputError(`닉네임은 ${NICK.min}~${NICK.max}자로 적어 주세요`);
    out.nickname = nick;
  }
  if (input.avatar !== undefined) {
    if (!Object.hasOwn(AVATARS, input.avatar)) throw new InputError("프로필 색을 다시 골라 주세요");
    out.avatar = input.avatar;
  }
  if (input.taste !== undefined) {
    const moods = (Array.isArray(input.taste?.moods) ? input.taste.moods : []).filter((m) => MOODS.includes(m));
    const strength = STRENGTHS.some((s) => s.ratio === input.taste?.strength) ? input.taste.strength : 3;
    out.taste = { moods: [...new Set(moods)], strength };
  }
  return out;
}

/**
 * 회원 만들기 — 약관 동의와 (하는 때면) 본인인증을 마친 가입 기록(signups.js)에서만. 나이 · 동의는 화면이 보낸 값이 아니라 그 기록의 것을 쓴다.
 * @param {object} signup 가입하는 중인 기록
 * @param {{nickname: string, avatar?: string, taste?: object}} input
 */
export async function createMember(signup, input) {
  if (!signup?.verified || !signup.agreements) throw new InputError("만 19세 인증을 먼저 해 주세요");
  const now = new Date();
  const doc = {
    _id: `m_${crypto.randomBytes(6).toString("hex")}`,
    provider: signup.provider,
    logins: [signup.login],
    email: signup.email || null,
    ...profile({ nickname: input.nickname ?? "", avatar: input.avatar || "highball", taste: input.taste || {} }),
    birthYear: signup.verified.birthYear, // 본인인증 없이 가입하면 null
    adultVerified: true,
    verifiedBy: signup.verified.by === "self" ? "self" : "identity", // self = 약관의 만 19세 이상 동의만(2026-12-30~)
    verifiedAt: signup.verified.at,
    ...(signup.verified.ciHash ? { ciHash: signup.verified.ciHash } : {}),
    agreements: signup.agreements,
    // 어느 판에 동의했는지 — 동의할 때 시행 중이던 이용약관 · 개인정보처리방침 판 번호(없으면 null). 약관이 바뀌면 다시 묻는 기준
    consentVersions: signup.consentVersions,
    status: "active",
    createdAt: now,
    updatedAt: now,
    lastSeenAt: now,
  };
  try {
    await (await members()).insertOne(doc);
    return doc;
  } catch (e) {
    if (e.code !== 11000) throw e;
    // 두 창에서 동시에 가입을 끝냈다 — 먼저 만들어진 회원으로 들어간다
    const had = (await memberByLogin(signup.login)) || (signup.verified.ciHash && (await memberByCi(signup.verified.ciHash)));
    if (had) return had;
    throw e;
  }
}

/** 로그인한 계정의 회원 — 이메일이 바뀌었으면 맞춰 둔다 */
export async function memberByLogin(login, email = null) {
  const m = await (await members()).findOne({ logins: login });
  if (m && email && email !== m.email && login.startsWith(`${m.provider}:`)) {
    await (await members()).updateOne({ _id: m._id }, { $set: { email } });
    m.email = email;
  }
  return m;
}

/** 본인인증으로 확인한 같은 사람의 회원 */
export async function memberByCi(ciHash) {
  return (await members()).findOne({ ciHash });
}

/** 같은 사람이 다른 계정으로 들어왔다 — 새 회원을 만들지 않고 그 계정을 더한다 */
export async function linkLogin(id, { login }) {
  return (await members()).findOneAndUpdate({ _id: id }, { $addToSet: { logins: login }, $set: { updatedAt: new Date() } }, { returnDocument: "after" });
}

/** 회원 자신이 고치기 — 프로필과 이벤트·혜택 알림 동의 */
export async function updateSelf(id, input) {
  const set = { ...profile(input), updatedAt: new Date() };
  if (input.marketing !== undefined) set["agreements.marketing"] = input.marketing ? new Date() : null;
  return (await members()).findOneAndUpdate({ _id: id }, { $set: set }, { returnDocument: "after" });
}

export async function deleteMember(id) {
  const res = await (await members()).deleteOne({ _id: id });
  // 이용 기록은 통계로만 남긴다 — 누구의 것인지(회원 번호)는 지운다(개인정보처리방침 3항, 2026-10-28)
  await (await getDb()).collection("activity").updateMany({ memberId: id }, { $set: { memberId: null } });
  // 모두의 레시피에 올린 글 · 사진(닉네임이 붙어 있다), 셀러 · 찍은 기록 · 취향, 다른 기기의 로그인도 지운다
  await Promise.all([
    deletePostsOf(id).catch((e) => console.error("[members delete posts]", e.message)),
    deleteRecords(id).catch((e) => console.error("[members delete records]", e.message)),
    endSessionsOf(id).catch((e) => console.error("[members delete sessions]", e.message)),
  ]);
  return res;
}

// ── 어드민

/** 목록 — 닉네임 검색, 상태 거르기, 가입 최신순. 회원마다 저장·보냄·만들어 봄 수를 붙인다 */
export async function listMembers({ q = "", status = "", limit = 100 } = {}) {
  const db = await getDb();
  const filter = {};
  if (q.trim()) filter.nickname = { $regex: q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  if (status) filter.status = status;
  const list = await db.collection("members").find(filter).sort({ createdAt: -1 }).limit(limit).toArray();
  const counts = await db
    .collection("activity")
    .aggregate([
      { $match: { memberId: { $in: list.map((m) => m._id) } } },
      { $group: { _id: { m: "$memberId", t: "$type" }, n: { $sum: 1 } } },
    ])
    .toArray();
  const byMember = {};
  for (const c of counts) (byMember[c._id.m] ||= {})[c._id.t] = c.n;
  const total = await db.collection("members").countDocuments(filter);
  return { total, items: list.map((m) => ({ ...publicMember(m), activity: byMember[m._id] || {} })) };
}

export async function setStatus(id, status) {
  if (!["active", "suspended"].includes(status)) throw new InputError("상태 값이 맞지 않아요");
  return (await members()).findOneAndUpdate({ _id: id }, { $set: { status, updatedAt: new Date() } }, { returnDocument: "after" });
}
