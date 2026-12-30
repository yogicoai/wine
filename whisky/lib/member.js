// 회원 — 가입 · 로그인 · 회원정보(브라우저 쪽).
//
// 회원정보는 서버(whiskylens.members, app/api/members)에 둔다. 로그인 상태는 화면이 읽을 수 없는 쿠키라(whisky/lib/server/session.js)
// 요청에 저절로 붙는다. 화면은 "로그인했다"는 표시 쿠키(bl_in)만 보고 서버에 물을지 정한다.
// 화면이 빨리 뜨게 회원정보의 사본을 기기에도 둔다(getMember) — 서버와 다르면 서버가 맞다(refreshMember).
// 가입 순서는 카카오 로그인 → 약관 동의 → 만 19세 본인인증 → 프로필(components/SignupFlow.js). 칸의 뜻은 whisky/member-data.md.
// 상수와 isAdultYear 는 서버(lib/server/members.js · signups.js)도 같이 쓴다.

const KEY = "wl.member";

/** 가입 방법 — 지금 여는 것은 카카오 하나다(2026-12-30). 나머지는 그 전에 가입한 회원을 부르는 이름 */
export const PROVIDERS = {
  kakao: { name: "카카오" },
  naver: { name: "네이버" },
  google: { name: "Google" },
  email: { name: "이메일" },
};

/** 동의 항목 — 필수 셋은 모두 받아야 가입된다. 서버가 동의한 때를 남긴다(선택 항목은 바꿀 수 있다) */
export const AGREEMENTS = [
  { key: "terms", label: "서비스 이용약관", required: true },
  { key: "privacy", label: "개인정보 수집·이용", required: true },
  { key: "adult", label: "만 19세 이상입니다", required: true },
  { key: "marketing", label: "이벤트·혜택 알림 받기", required: false },
];

/** 프로필 색 — 레시피 카드 색에서 골랐다(lib/look.js) */
export const AVATARS = {
  highball: "#9cc3d5",
  lemon: "#ecd97a",
  cola: "#a4513e",
  tonic: "#97d0bf",
  ginger: "#e8a95b",
  earlgrey: "#b3a7d1",
};

/** 좋아하는 농도 — 레시피 상세의 "농도"를 처음에 이 값으로 고를 수 있게 남긴다 */
export const STRENGTHS = [
  { ratio: 2, label: "진하게" },
  { ratio: 3, label: "보통" },
  { ratio: 4, label: "연하게" },
];

export const NICK = { min: 2, max: 12 };

/**
 * 청소년보호법의 "청소년"은 만 19세 미만이되, 만 19세가 되는 해의 1월 1일을 맞은 사람은 뺀다 —
 * 그래서 태어난 해만으로 가른다(올해 − 태어난 해 ≥ 19 이면 이용 가능). "올해"는 한국 시각으로 센다(서버 시계는 세계 표준시다).
 */
export function isAdultYear(birthYear, now = new Date()) {
  const y = Number(birthYear);
  return Number.isInteger(y) && y > 1900 && new Date(now.getTime() + 9 * 3600e3).getUTCFullYear() - y >= 19;
}

/** "2026.10.27" */
export const shortDate = (iso) => (iso ? String(iso).slice(0, 10).replace(/-/g, ".") : "");

// ── 기기에 둔 사본

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

/** 로그인했는가 — 서버가 준 표시 쿠키를 본다(지난 로그인의 사본만 남은 기기를 회원으로 보지 않게) */
export const signedIn = () => typeof document !== "undefined" && /(?:^|;\s*)bl_in=1/.test(document.cookie);

/** 기기에 둔 회원정보 사본 — 로그인하지 않았거나 아직 받지 않았으면 null */
export const getMember = () => (signedIn() ? read(KEY) : null);

/** 회원정보 — 사본이 있으면 그것, 방금 로그인해 사본이 없으면 서버에서 받아 온다 */
export const loadMember = async () => getMember() || (signedIn() ? refreshMember() : null);

function keep(member) {
  try {
    localStorage.setItem(KEY, JSON.stringify(member));
    // 공유할 때 "보내는 사람"에 닉네임이 들어가게
    localStorage.setItem("wl.nick", JSON.stringify(member.nickname));
    window.dispatchEvent(new Event("wl-storage"));
  } catch {}
}

function forget(keys = [KEY]) {
  try {
    for (const k of keys) localStorage.removeItem(k);
    window.dispatchEvent(new Event("wl-storage"));
  } catch {}
}

/** 로그아웃 — 이 기기의 로그인만 푼다. 이 기기에 저장한 레시피·내 바는 남는다 */
export async function signOut() {
  await api("POST", "/api/auth/logout");
  forget();
}

// ── 서버

async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error("인터넷 연결을 확인해 주세요"), { status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "잠시 뒤 다시 해 주세요"), { status: res.status, ...data });
  return data;
}

// ── 가입하는 중 — 순서와 규칙은 서버가 지킨다(whisky/lib/server/signups.js)

/** 지금 단계 — { step: "terms"|"identity"|"profile", email, agreements, request } */
export const signupState = () => api("GET", "/api/auth/signup");

/** 약관 동의 — 체크 여부만 보낸다. 동의한 때는 서버가 찍고, 본인인증 번호를 정해 돌려준다 */
export const agreeTerms = (agreements) => api("POST", "/api/auth/signup", { agreements });

/** 본인인증 결과 확인 — 서버가 인증 회사에 직접 묻는다. 이미 회원인 사람이면 그 회원으로 로그인된다({member, next}) */
export async function checkIdentity() {
  const r = await api("PUT", "/api/auth/signup");
  if (r.member) keep(r.member);
  return r;
}

/** 가입 마치기 — {nickname, avatar, taste}. 회원과, 하던 화면(next)을 돌려준다 */
export async function signUp(input) {
  const r = await api("POST", "/api/members", input);
  keep(r.member);
  return r;
}

let refreshing = null; // 한 화면에서 여러 부품이 함께 부른다 — 요청은 하나로

/** 서버의 회원정보로 사본을 맞춘다 — 로그인이 더는 맞지 않으면(기간이 지남 · 어드민이 지움 · 탈퇴) 로그아웃 상태로 */
export function refreshMember() {
  if (!signedIn()) {
    if (read(KEY)) forget();
    return Promise.resolve(null);
  }
  refreshing ||= api("GET", "/api/members/me")
    .then(({ member }) => {
      keep(member);
      return member;
    })
    .catch((e) => {
      if (e.status !== 401) return getMember(); // 서버가 잠깐 안 되면 사본으로 버틴다
      forget();
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** 회원정보 고치기 — {nickname, avatar, taste} 나 {marketing: true|false} */
export async function updateMember(patch) {
  const { member } = await api("PATCH", "/api/members/me", patch);
  keep(member);
  return member;
}

/** 탈퇴 — 서버의 회원정보를 지우고, 이 기기에 남긴 것도 모두 지운다 */
export async function withdraw() {
  await api("DELETE", "/api/members/me");
  forget([KEY, "wl.saved", "wl.bar", "wl.nick", "wl.stats"]);
}

/** 로그인 화면 주소 — 마치면 보던 화면으로 돌아온다 */
export const loginHref = (next) => `/login${next ? `?next=${encodeURIComponent(next)}` : ""}`;

/** 카카오 로그인을 바로 시작하는 주소 — 카카오톡 안의 브라우저에서도 된다 */
export const kakaoHref = (next) => `/api/auth/kakao${next ? `?next=${encodeURIComponent(next)}` : ""}`;

export const googleHref = (next) => `/api/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`;

/** 앱 안의 브라우저인가 — 구글은 이런 곳(카카오톡 · 인스타 · 네이버 앱 …)의 로그인을 막는다(403). 그곳에서는 구글 단추를 숨긴다 */
export function insideApp(ua) {
  return /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|\bLine\/|DaumApps|; wv\)/i.test(ua || "");
}

