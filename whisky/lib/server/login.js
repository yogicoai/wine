// 로그인 창구 — 카카오 하나(2026-12-30 사용자 결정 "카카오 로그인만 남기자", 그 전엔 Google).
//
// 카카오 로그인만으로는 나이를 알 수 없다. 가입은 카카오 로그인 → 약관 동의(만 19세 이상 확인 포함) → [본인인증] → 프로필.
// 본인인증(identity.js, 건당 요금)은 포트원 값 셋이 있을 때만 하고, 없으면 약관의 "만 19세 이상입니다" 동의로 가입한다
// (2026-12-30 사용자 "일단은 카카오에서 할 수 있는 정도로만" — 술을 팔지 않는 정보 서비스). 값을 넣으면 인증 단계가 저절로 생긴다.
// 아래 값 둘과, 시행 중인 이용약관 · 개인정보처리방침이 다 있어야 문을 연다(없는 문서에 동의를 받을 수는 없다) —
// 하나라도 비면 화면은 "준비 중"이고 서버도 받지 않는다. 값은 Vercel 환경 변수에만 둔다(docs/배포체크리스트.md "회원 가입 열기").

import { env } from "../../../lib/env.js";
import { secret } from "./session.js";
import { liveVersions } from "./legal.js";
import { LEGAL_KINDS } from "../legal.js";

const NEED = ["KAKAO_CLIENT_ID", "KAKAO_CLIENT_SECRET"];
const IDENTITY = ["PORTONE_STORE_ID", "PORTONE_CHANNEL_KEY", "PORTONE_API_SECRET"];

/** 만 19세 본인인증을 하는가 — 포트원 값 셋이 다 있을 때만. 하나라도 빠지면 하지 않는다(반쯤 넣은 값으로 인증 창을 열지 않게) */
export const identityOn = () => IDENTITY.every((k) => env(k));

/** 가입을 여는 데 아직 모자란 것 — 넣지 않은 값의 이름과 게시하지 않은 문서. 관리 화면이 보여 준다(값은 내보내지 않는다) */
export async function signupMissing() {
  const live = await liveVersions();
  return { identity: identityOn(), settings: NEED.filter((k) => !env(k)), docs: ["terms", "privacy"].filter((k) => !live[k]).map((k) => LEGAL_KINDS[k].title) };
}

/** 가입 · 로그인을 열었는가 */
export async function signupOpen() {
  if (NEED.some((k) => !env(k))) return false;
  return !(await signupMissing()).docs.length;
}

/** 이 요청이 들어온 주소(https://…) — 카카오가 돌려보낼 곳. 카카오에 등록하지 않은 주소면 카카오가 거절한다 */
export function originOf(request) {
  const h = request.headers;
  const host = h.get("x-forwarded-host") || h.get("host") || new URL(request.url).host;
  const proto = h.get("x-forwarded-proto")?.split(",")[0] || (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

/** 로그인한 뒤 갈 곳 — 이 앱 안의 화면만(다른 사이트로 보내는 데 쓰이지 않게). 아니면 null */
export function safeNext(value) {
  if (!value) return null;
  try {
    const u = new URL(String(value), "https://here.invalid");
    const path = u.pathname + u.search;
    // "//다른사이트" 로 시작하는 길은 브라우저가 다른 사이트 주소로 읽는다("/a/..//다른사이트" 도 풀리면 그 모양이 된다)
    if (u.origin !== "https://here.invalid" || u.pathname.startsWith("//") || path.length > 300) return null;
    return /^\/(api|login|signup)(\/|$)/.test(u.pathname) ? null : path;
  } catch {
    return null;
  }
}

// ── 카카오 — OAuth 코드 방식. 받는 것은 카카오 회원번호(id)뿐이다(닉네임 · 사진은 받아도 쓰지 않고 남기지 않는다).
//   https://developers.kakao.com/docs/latest/ko/kakaologin/rest-api

const KAKAO_AUTH = "https://kauth.kakao.com/oauth/authorize";
const KAKAO_TOKEN = "https://kauth.kakao.com/oauth/token";
const KAKAO_ME = "https://kapi.kakao.com/v2/user/me";

/** 카카오 값 둘(KAKAO_CLIENT_ID = REST API 키, KAKAO_CLIENT_SECRET)이 있는가 */
export const kakaoReady = () => !!(env("KAKAO_CLIENT_ID") && env("KAKAO_CLIENT_SECRET"));

export const kakaoCallbackUrl = (request) => `${originOf(request)}/api/auth/kakao/callback`;

export function kakaoStart(redirectUri) {
  const check = { state: secret() };
  const url = `${KAKAO_AUTH}?${new URLSearchParams({ client_id: env("KAKAO_CLIENT_ID"), redirect_uri: redirectUri, response_type: "code", state: check.state })}`;
  return { url, check };
}

/** 카카오가 준 코드 → { login: "kakao:<회원번호>", email: null }. 맞지 않으면 던진다 */
export async function kakaoFinish({ code, redirectUri }) {
  const res = await fetch(KAKAO_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: env("KAKAO_CLIENT_ID"), client_secret: env("KAKAO_CLIENT_SECRET"), redirect_uri: redirectUri, code }),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  const tok = await res.json().catch(() => ({}));
  if (!res.ok || !tok.access_token) throw new Error(`카카오 응답 ${res.status} ${tok.error || ""} ${tok.error_code || ""}`);
  const me = await fetch(KAKAO_ME, { headers: { authorization: `Bearer ${tok.access_token}` }, signal: AbortSignal.timeout(8000), cache: "no-store" });
  const who = await me.json().catch(() => ({}));
  if (!me.ok || !who.id) throw new Error(`카카오 회원 정보 ${me.status}`);
  return { login: `kakao:${who.id}`, email: null };
}
