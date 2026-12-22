// 이 요청이 누구의 것인가 — 셀러 · 찍은 기록 · 취향 문답을 사람마다 나누는 자리(보틀렌즈만). 규칙은 lib/records.js.
//
// 로그인했으면 회원, 아니면 손님(기기마다 준 쿠키). 처음 온 손님은 무언가를 남길 때(create) 쿠키를 받는다 — 보기만 하면 주지 않는다.

import { cookies } from "next/headers";
import { after } from "next/server";
import { getDb } from "./mongodb.js";
import { BOTTLE } from "./appProfile.js";
import { memberOf, readCookie, secret } from "../whisky/lib/server/session.js";
import { GUEST_COOKIE, GUEST_DAYS, dropPhotos, ensureIndexes, guestIdOf, touchGuest } from "./records.js";

const today = () => Math.floor(Date.now() / (24 * 3600e3)).toString(36);

async function giveCookie(token) {
  (await cookies()).set(GUEST_COOKIE, `${token}.${today()}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GUEST_DAYS * 24 * 3600,
  });
}

/**
 * @param {Request} request
 * @param {{create?: boolean}} opts create — 기록을 남기는 요청이면 true. 처음 온 손님에게 쿠키를 준다
 * @returns {Promise<null | {id: string, guest: boolean}>} 주인을 나누지 않는 앱은 null
 */
export async function ownerOf(request, { create = false } = {}) {
  if (!BOTTLE) return null;
  if (create) await ensureIndexes(await getDb());
  const member = await memberOf(request);
  if (member) return { id: member._id, guest: false };

  const cookie = readCookie(request, GUEST_COOKIE);
  const id = guestIdOf(cookie);
  if (!id) {
    if (!create) return { id: "-", guest: true }; // 처음 온 손님 — 아직 제 것이 없다(아무것도 걸리지 않는 이름)
    const token = secret(24);
    await giveCookie(token);
    return { id: guestIdOf(token), guest: true };
  }
  // 하루에 한 번 — 다시 온 손님의 쿠키와 기록이 지워질 때를 뒤로 미룬다
  const [token, day] = cookie.split(".");
  if (day !== today()) {
    await Promise.all([giveCookie(token), touchGuest(await getDb(), id)]);
  }
  return { id, guest: true };
}

/** 지운 기록의 사진 파일 지우기 — 응답을 보낸 뒤에 한다(파일 서버가 느려도 화면이 기다리지 않게) */
export function dropPhotosLater(docs) {
  if (docs.length) after(async () => dropPhotos(await getDb(), docs).catch((e) => console.error("[photos]", e.message)));
}
