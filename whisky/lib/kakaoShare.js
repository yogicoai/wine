"use client";

// 카카오톡 공유 — 카카오 JavaScript SDK 의 sendScrap 으로 주소를 보낸다.
// 카톡이 그 주소의 미리보기(og 태그 — 레시피는 /api/card …&size=og)를 읽어 카드로 만든다.
// 값: NEXT_PUBLIC_KAKAO_JS_KEY (카카오 앱 "보틀렌즈"의 JavaScript 키, 화면에 공개되는 값).
// 카카오 콘솔의 JavaScript 키 설정에 사이트 도메인이 등록돼 있어야 한다.

const SDK = "https://t1.kakaocdn.net/kakao_js_sdk/2.7.8/kakao.min.js";
const KEY = process.env.NEXT_PUBLIC_KAKAO_JS_KEY || "";

export const kakaoShareOn = () => Boolean(KEY);

let loading = null;
function load() {
  if (window.Kakao) return Promise.resolve(window.Kakao);
  if (!loading) {
    loading = new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = SDK;
      s.async = true;
      s.crossOrigin = "anonymous";
      s.onload = () => (window.Kakao ? ok(window.Kakao) : fail(new Error("no Kakao")));
      s.onerror = () => {
        loading = null;
        fail(new Error("sdk load failed"));
      };
      document.head.appendChild(s);
    });
  }
  return loading;
}

/** 주소를 카카오톡으로 보낸다. 실패하면 false */
export async function kakaoShare(url) {
  if (!KEY) return false;
  try {
    const Kakao = await load();
    if (!Kakao.isInitialized()) Kakao.init(KEY);
    Kakao.Share.sendScrap({ requestUrl: url });
    return true;
  } catch {
    return false;
  }
}
