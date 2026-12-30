// 로그인 상태 — 쿠키와 세션(member_sessions 컬렉션).
//
// 로그인하면 무작위 열쇠를 쿠키(bl_session)에 담고 DB 에는 그 해시만 둔다. 화면의 자바스크립트는 이 쿠키를 읽지 못한다(httpOnly).
// 대신 "로그인했다"는 표시만 담은 쿠키(bl_in)를 함께 준다 — 로그인하지 않은 사람의 화면이 매번 서버에 묻지 않게.
// SameSite=Lax 라 다른 사이트가 이 앱으로 보내는 쓰기 요청(POST · PATCH · DELETE)에는 쿠키가 붙지 않는다.
//
// member_sessions: { _id(열쇠의 해시), memberId, createdAt, lastSeenAt, expiresAt } — 180일 뒤 저절로 지워진다(TTL).

import crypto from "node:crypto";
import { getDb } from "./db.js";

export const COOKIE = { session: "bl_session", mark: "bl_in", signup: "bl_signup", kakao: "bl_kakao", google: "bl_google" };

const DAYS = 180;
const HOUR = 3600e3;

export const hash = (v) => crypto.createHash("sha256").update(v).digest("hex");
export const secret = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");

// ── 쿠키

export function readCookie(request, name) {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** 응답에 쿠키를 붙인다 — value 가 비면 지운다 */
export function putCookie(res, name, value, { maxAge = 0, path = "/", httpOnly = true } = {}) {
  const parts = [`${name}=${encodeURIComponent(value || "")}`, `Path=${path}`, `Max-Age=${value ? Math.round(maxAge) : 0}`, "SameSite=Lax"];
  if (httpOnly) parts.push("HttpOnly");
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  res.headers.append("set-cookie", parts.join("; "));
  return res;
}

// ── 세션

let indexed = false;
async function sessions() {
  const col = (await getDb()).collection("member_sessions");
  if (!indexed) {
    indexed = true;
    await Promise.all([col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }), col.createIndex({ memberId: 1 })]).catch((e) => {
      indexed = false;
      console.error("[session index]", e.message);
    });
  }
  return col;
}

/** 로그인시키기 — 응답에 쿠키를 붙인다 */
export async function signIn(res, memberId) {
  const token = secret();
  const now = new Date();
  const maxAge = DAYS * 24 * 3600;
  await (await sessions()).insertOne({ _id: hash(token), memberId, createdAt: now, lastSeenAt: now, expiresAt: new Date(now.getTime() + maxAge * 1000) });
  putCookie(res, COOKIE.session, token, { maxAge });
  return putCookie(res, COOKIE.mark, "1", { maxAge, httpOnly: false });
}

/** 쿠키 지우기 — 로그아웃 · 탈퇴 · 더는 맞지 않는 세션 */
export function clearSession(res) {
  putCookie(res, COOKIE.session, "");
  return putCookie(res, COOKIE.mark, "", { httpOnly: false });
}

export async function endSession(request) {
  const token = readCookie(request, COOKIE.session);
  if (token) await (await sessions()).deleteOne({ _id: hash(token) });
}

/** 그 회원의 로그인을 모든 기기에서 푼다 — 탈퇴할 때 */
export async function endSessionsOf(memberId) {
  await (await sessions()).deleteMany({ memberId });
}

/** 지금 로그인한 회원 — 없으면 null. 마지막 접속 시각은 한 시간에 한 번만 남긴다(요청마다 쓰지 않게) */
export async function memberOf(request) {
  const token = readCookie(request, COOKIE.session);
  if (!token) return null;
  const now = new Date();
  const s = await (await sessions()).findOne({ _id: hash(token) });
  if (!s || s.expiresAt <= now) return null; // TTL 이 지우기 전(최대 1~2분)에도 기간이 지났으면 받지 않는다
  const members = (await getDb()).collection("members");
  const m = await members.findOne({ _id: s.memberId });
  if (m && now - s.lastSeenAt > HOUR) {
    await Promise.all([
      (await sessions()).updateOne({ _id: s._id }, { $set: { lastSeenAt: now } }),
      members.updateOne({ _id: m._id }, { $set: { lastSeenAt: now } }),
    ]);
  }
  return m;
}
