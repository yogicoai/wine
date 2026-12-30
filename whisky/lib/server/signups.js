// 가입하는 중인 사람(signups 컬렉션) — 카카오 로그인은 마쳤지만 아직 회원이 아닌 상태. 두 시간 뒤 저절로 지워진다.
//
// 순서는 서버가 지킨다: 약관 동의(saveAgreements) → 만 19세 본인인증(confirmIdentity) → 프로필(members.js createMember).
// 본인인증을 하지 않을 때(login.js identityOn 이 거짓)는 약관의 "만 19세 이상입니다" 동의가 확인을 대신한다 — verified.by "self".
// 화면이 건너뛰어 불러도 앞 단계가 없으면 받지 않는다. 인증 번호도 서버가 정해, 남의 인증 결과를 가져다 쓸 수 없다.
//
// { _id(쿠키 열쇠의 해시), login("kakao:<회원번호>"), provider, email, next(끝난 뒤 갈 화면), agreements, consentVersions,
//   identity{id}, tries, verified{birthYear, ciHash, at}, createdAt, expiresAt }

import crypto from "node:crypto";
import { getDb } from "./db.js";
import { COOKIE, hash, putCookie, readCookie, secret, signIn } from "./session.js";
import { identityRequest, readIdentity } from "./identity.js";
import { identityOn } from "./login.js";
import { InputError, consentVersions, linkLogin, memberByCi } from "./members.js";
import { AGREEMENTS, isAdultYear } from "../member.js";
import { GUEST_COOKIE, guestIdOf, moveRecords } from "../../../lib/records.js";
import { dropPhotosLater } from "../../../lib/owner.js";

const HOURS = 2;
const TRIES = 10; // 한 번 가입하는 동안 인증 번호를 새로 받을 수 있는 횟수

export class UnderageError extends Error {}

let indexed = false;
async function signups() {
  const col = (await getDb()).collection("signups");
  if (!indexed) {
    indexed = true;
    await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch((e) => {
      indexed = false;
      console.error("[signups index]", e.message);
    });
  }
  return col;
}

/** 지금 가입하는 중인 사람 — 쿠키가 없거나 두 시간이 지났으면 null */
export async function signupOf(request) {
  const token = readCookie(request, COOKIE.signup);
  if (!token) return null;
  const doc = await (await signups()).findOne({ _id: hash(token) });
  return doc && doc.expiresAt > new Date() ? doc : null;
}

/** 가입 시작 — 같은 계정으로 다시 들어왔으면 하던 데서 잇는다(마친 본인인증을 또 시키지 않게). 응답에 쿠키를 붙인다 */
export async function beginSignup(request, res, { login, email, next }) {
  const col = await signups();
  const old = await signupOf(request);
  if (old?.login === login) {
    await col.updateOne({ _id: old._id }, { $set: { email, next } });
    return res;
  }
  const token = secret();
  const now = new Date();
  await col.insertOne({
    _id: hash(token),
    login,
    provider: login.split(":")[0],
    email,
    next,
    agreements: null,
    identity: null,
    tries: 0,
    verified: null,
    createdAt: now,
    expiresAt: new Date(now.getTime() + HOURS * 3600e3),
  });
  return putCookie(res, COOKIE.signup, token, { maxAge: HOURS * 3600 });
}

export async function dropSignup(doc) {
  await (await signups()).deleteOne({ _id: doc._id });
}

/** 화면에 알려 줄 것 — 지금 단계와 인증 창에 넣을 값 */
export function signupView(doc) {
  const step = doc.verified ? "profile" : doc.agreements ? "identity" : "terms";
  return {
    step,
    provider: doc.provider,
    email: doc.email,
    agreements: Object.fromEntries(AGREEMENTS.map((a) => [a.key, !!doc.agreements?.[a.key]])),
    identity: identityOn(), // 화면이 단계 줄에 "19세 인증"을 넣을지
    ...(step === "identity" ? { request: identityRequest(doc.identity.id) } : {}),
  };
}

/** 1단계 약관 동의 — 동의한 때와 그때 시행 중이던 판을 남기고, 인증 번호를 새로 정한다 */
export async function saveAgreements(doc, input) {
  const missing = AGREEMENTS.filter((a) => a.required && !input?.[a.key]);
  if (missing.length) throw new InputError(`${missing.map((a) => a.label).join(", ")}에 동의해 주세요`);
  if (!doc.verified && doc.tries >= TRIES) throw new InputError("인증을 여러 번 시도했어요. 처음부터 다시 로그인해 주세요");
  const now = new Date();
  const set = {
    agreements: Object.fromEntries(AGREEMENTS.map((a) => [a.key, input[a.key] ? now : null])),
    consentVersions: await consentVersions(),
    ...(doc.verified
      ? {}
      : identityOn()
        ? { identity: { id: `bl-${crypto.randomUUID()}` }, tries: doc.tries + 1 }
        : { verified: { birthYear: null, ciHash: null, at: now, by: "self" } }), // 본인인증 없이 — 만 19세 동의가 확인
  };
  await (await signups()).updateOne({ _id: doc._id }, { $set: set });
  return { ...doc, ...set };
}

const NOT_YET = {
  wait: "인증이 아직 끝나지 않았어요. 인증을 마친 뒤 다시 눌러 주세요",
  test: "시험용 인증이라 가입할 수 없어요",
  nobirth: "태어난 해를 확인하지 못했어요. 다른 인증 방법으로 다시 해 주세요",
};

/**
 * 2단계 본인인증 — 포트원에 결과를 직접 묻는다.
 * 만 19세 미만이면 가입하던 기록을 지우고 던진다. 이미 회원인 사람이 다른 계정으로 들어온 것이면 새 회원을 만들지 않고 그 회원에 잇는다.
 * @returns {Promise<{member: object}|{doc: object}>}
 */
export async function confirmIdentity(doc) {
  if (doc.verified) return { doc };
  if (!doc.agreements || !doc.identity) throw new InputError("약관 동의부터 해 주세요");
  if (!identityOn()) throw new InputError("지금은 본인인증을 하지 않아요. 처음부터 다시 로그인해 주세요");
  const r = await readIdentity(doc.identity.id);
  if (!r.ok) throw new InputError(NOT_YET[r.why]);
  if (!isAdultYear(r.birthYear)) {
    await dropSignup(doc);
    throw new UnderageError("만 19세 미만은 가입할 수 없어요");
  }
  const had = r.ciHash ? await memberByCi(r.ciHash) : null;
  if (had) {
    const member = await linkLogin(had._id, doc);
    await dropSignup(doc);
    return { member };
  }
  const verified = { birthYear: r.birthYear, ciHash: r.ciHash, at: new Date() };
  await (await signups()).updateOne({ _id: doc._id }, { $set: { verified } });
  return { doc: { ...doc, verified } };
}

/** 회원으로 들어가기 — 로그인 쿠키를 주고, 로그인하기 전에 이 기기에서 쌓은 셀러 · 기록을 계정으로 옮긴다 */
export async function enter(request, res, member) {
  await signIn(res, member._id);
  putCookie(res, COOKIE.signup, "");
  const guest = guestIdOf(readCookie(request, GUEST_COOKIE));
  if (guest) {
    // 옮기지 못해도 로그인은 된다 — 손님 쿠키를 남겨 두어 다음 로그인 때 다시 옮긴다
    const moved = await moveRecords(guest, member._id).catch((e) => console.error("[move records]", e.message));
    if (moved) {
      putCookie(res, GUEST_COOKIE, "");
      dropPhotosLater(moved); // 최근 40개를 넘어 밀려난 기록의 사진
    }
  }
  return res;
}
