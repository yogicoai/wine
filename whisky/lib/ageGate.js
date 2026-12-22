// 처음 들어온 사람에게 "만 19세 이상인가요?"를 한 번 묻는다(2026-12-22 사용자 요청) — 화면은 whisky/components/AgeGate.js.
//
// - "예"라고 답하면 쿠키(bl_adult)에 1년 동안 적어 두고 그 기기에서는 다시 묻지 않는다. 회원(bl_in)은 가입할 때 본인인증을 했으니 묻지 않는다.
// - "아니요"면 이용할 수 없다는 안내만 남긴다(기억하지 않는다 — 새로 열면 다시 묻는다).
// - 약관 세 문서와 관리 화면은 묻지 않는다 — 답하기 전에도 읽을 수 있어야 한다.
// - 답한 사람에게 물음 화면이 한순간도 보이지 않게, 첫 그림 전에 도는 script(AGE_GATE_SCRIPT)가 가린다.
//   그래서 페이지를 서버가 미리 만들어 두어도(정적 화면) 그대로 쓸 수 있다. 쿠키를 바꾸면 이 script 와 방침(legal-drafts.js 11항)도 같이 고친다.

export const ADULT_COOKIE = "bl_adult";
export const ADULT_DAYS = 365;

/** 묻지 않는 화면 — 약관 · 방침 · 청소년보호정책 · 관리 화면 */
export const AGE_FREE = /^\/(terms|privacy|youth|admin)(\/|$)/;

const has = (name) => new RegExp(`(?:^|;\\s*)${name}=1`).test(document.cookie);

/** 이미 답했거나 회원인가(브라우저에서만) */
export const ageAnswered = () => has(ADULT_COOKIE) || has("bl_in");

/** "예" — 이 기기에서는 1년 동안 다시 묻지 않는다 */
export function rememberAdult() {
  document.cookie = `${ADULT_COOKIE}=1; path=/; max-age=${ADULT_DAYS * 24 * 3600}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
}

/** head 안에서 첫 그림 전에 도는 script — 답한 사람 · 회원이면 물음 화면을 가린다. 회원인데 답한 표시가 없으면 적어 둔다(로그아웃해도 다시 묻지 않게) */
export const AGE_GATE_SCRIPT = `try{var c=document.cookie,a=/(?:^|;\\s*)${ADULT_COOKIE}=1/.test(c);if(!a&&/(?:^|;\\s*)bl_in=1/.test(c)){document.cookie="${ADULT_COOKIE}=1; path=/; max-age=${ADULT_DAYS * 24 * 3600}; samesite=lax"+(location.protocol==="https:"?"; secure":"");a=true}if(a){var s=document.createElement("style");s.textContent=".age-gate{display:none!important}";document.head.appendChild(s)}}catch(e){}`;
