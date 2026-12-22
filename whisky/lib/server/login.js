// 로그인 창구 — 지금은 구글 하나. 카카오는 카카오 심사가 끝나면 더한다(2026-12-21 클라이언트 결정).
//
// 구글 로그인만으로는 나이를 알 수 없다. 그래서 가입은 구글 로그인 → 약관 동의 → 만 19세 본인인증(identity.js) → 프로필을
// 모두 지나야 끝난다. 아래 값 다섯과, 시행 중인 이용약관 · 개인정보처리방침이 다 있어야 문을 연다(없는 문서에 동의를 받을 수는 없다) —
// 하나라도 비면 화면은 "준비 중"이고 서버도 받지 않는다. 값은 Vercel 환경 변수에만 둔다(docs/배포체크리스트.md "회원 가입 열기").
//
// 구글 쪽은 OpenID Connect 의 기본 흐름(코드 방식 + PKCE)이다. 받는 것은 계정 고유 번호(sub)와 이메일뿐이고, 구글 열쇠는 보관하지 않는다.
//   https://developers.google.com/identity/openid-connect/openid-connect

import crypto from "node:crypto";
import { env } from "../../../lib/env.js";
import { secret } from "./session.js";
import { liveVersions } from "./legal.js";
import { LEGAL_KINDS } from "../legal.js";

const NEED = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "PORTONE_STORE_ID", "PORTONE_CHANNEL_KEY", "PORTONE_API_SECRET"];

/** 가입을 여는 데 아직 모자란 것 — 넣지 않은 값의 이름과 게시하지 않은 문서. 관리 화면이 보여 준다(값은 내보내지 않는다) */
export async function signupMissing() {
  const live = await liveVersions();
  return { settings: NEED.filter((k) => !env(k)), docs: ["terms", "privacy"].filter((k) => !live[k]).map((k) => LEGAL_KINDS[k].title) };
}

/** 가입 · 로그인을 열었는가 */
export async function signupOpen() {
  if (NEED.some((k) => !env(k))) return false;
  return !(await signupMissing()).docs.length;
}

/** 이 요청이 들어온 주소(https://…) — 구글이 돌려보낼 곳. 구글에 등록하지 않은 주소면 구글이 거절한다 */
export function originOf(request) {
  const h = request.headers;
  const host = h.get("x-forwarded-host") || h.get("host") || new URL(request.url).host;
  const proto = h.get("x-forwarded-proto")?.split(",")[0] || (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

export const callbackUrl = (request) => `${originOf(request)}/api/auth/google/callback`;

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

// ── 구글

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

/** 구글로 보낼 주소와, 돌아왔을 때 맞춰 볼 값(check — 쿠키에 담아 둔다) */
export function googleStart(redirectUri) {
  const check = { state: secret(), nonce: secret(), verifier: secret(48) };
  const url = `${AUTH_URL}?${new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email",
    state: check.state,
    nonce: check.nonce,
    code_challenge: crypto.createHash("sha256").update(check.verifier).digest("base64url"),
    code_challenge_method: "S256",
    prompt: "select_account", // 계정이 여럿인 사람이 고를 수 있게
  })}`;
  return { url, check };
}

/** 구글이 준 코드를 계정 정보로 바꾼다 → { login: "google:<번호>", email }. 맞지 않으면 던진다 */
export async function googleFinish({ code, redirectUri, check }) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: check.verifier,
    }),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`구글 응답 ${res.status} ${data.error || ""}`);
  return readIdToken(data.id_token, check.nonce);
}

/** 신분증(id_token) 읽기 — 구글 서버에서 https 로 바로 받은 것이라 서명은 다시 풀지 않고, 누구 앞으로 · 언제까지 · 이번 로그인의 것인지를 본다 */
export function readIdToken(token, nonce) {
  const c = JSON.parse(Buffer.from(String(token || "").split(".")[1] || "", "base64url").toString("utf8") || "{}");
  if (!ISSUERS.includes(c.iss) || c.aud !== env("GOOGLE_CLIENT_ID") || !(c.exp * 1000 > Date.now()) || !nonce || c.nonce !== nonce || !c.sub) {
    throw new Error("구글 신분증이 맞지 않음");
  }
  return { login: `google:${c.sub}`, email: c.email_verified ? String(c.email || "").slice(0, 254) || null : null };
}

