// 만 19세 본인인증 — 포트원(V2) · KG이니시스 통합인증.
//
// 인증 창은 브라우저가 띄우지만(whisky/lib/identity.js), 됐는지는 서버가 포트원에 직접 물어 정한다 — 브라우저가 보내 온 "성공"은 믿지 않는다.
// 결과에서 남기는 것은 태어난 해와 중복 가입 확인값(CI 를 되돌릴 수 없게 바꾼 것)뿐이다. 이름 · 전화번호는 읽지 않고, 생년월일은 해만 꺼내 쓴다.
// CI 는 카카오 인증서로 인증하면 오지 않는다(별도 서류 계약) — 그때는 태어난 해만 남는다.
//   https://developers.portone.io/opi/ko/extra/identity-verification/readme-v2

import { env } from "../../../lib/env.js";
import { hash } from "./session.js";

const API = "https://api.portone.io";

/** 인증 창에 넣을 값 — 브라우저에 보여도 되는 것들(공개 값)과 우리가 정한 인증 번호 */
export const identityRequest = (id) => ({ storeId: env("PORTONE_STORE_ID"), channelKey: env("PORTONE_CHANNEL_KEY"), identityVerificationId: id });

/**
 * 인증 결과 묻기.
 * @returns {Promise<{ok: true, birthYear: number, ciHash: string|null} | {ok: false, why: "wait"|"test"|"nobirth"}>} 포트원에 닿지 못하면 던진다
 */
export async function readIdentity(id) {
  const res = await fetch(`${API}/identity-verifications/${encodeURIComponent(id)}?storeId=${encodeURIComponent(env("PORTONE_STORE_ID"))}`, {
    headers: { authorization: `PortOne ${env("PORTONE_API_SECRET")}` },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (res.status === 404) return { ok: false, why: "wait" }; // 창을 열지 않았거나 인증을 시작하지 않았다
  const v = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`포트원 응답 ${res.status} ${v.type || ""}`);
  if (v.status !== "VERIFIED") return { ok: false, why: "wait" };
  // 시험용 채널은 아무 이름으로나 통과할 수 있다 — 운영에서는 받지 않는다
  if (process.env.NODE_ENV === "production" && v.channel?.type !== "LIVE") return { ok: false, why: "test" };
  const birthYear = Number(String(v.verifiedCustomer?.birthDate || "").slice(0, 4));
  if (!Number.isInteger(birthYear) || birthYear < 1900) return { ok: false, why: "nobirth" };
  const ci = v.verifiedCustomer.ci;
  return { ok: true, birthYear, ciHash: ci ? hash(`ci:${ci}`) : null };
}
