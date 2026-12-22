// 만 19세 본인인증 창(브라우저 쪽) — 포트원 SDK 를 불러 KG이니시스 통합인증 창을 띄운다.
//
// 여기서 받는 "성공"은 화면을 넘기는 신호일 뿐이다. 실제로 확인됐는지는 서버가 포트원에 묻는다(whisky/lib/server/identity.js).
// PC 는 창이 뜨고 결과가 돌아오지만, 휴대폰은 화면째 인증 쪽으로 넘어갔다가 redirectUrl 로 되돌아온다(주소 뒤에 identityVerificationId · code).
//   https://developers.portone.io/opi/ko/extra/identity-verification/readme-v2

const SDK = "https://cdn.portone.io/v2/browser-sdk.js";
let loading = null;

/** SDK 미리 불러 두기 — 단추를 누른 바로 그 순간에 창을 띄워야 브라우저가 막지 않는다 */
export function loadIdentity() {
  if (window.PortOne) return Promise.resolve();
  loading ||= new Promise((ok, fail) => {
    const s = document.createElement("script");
    const failed = () => {
      loading = null;
      s.remove();
      fail(new Error("인증 창을 준비하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요"));
    };
    s.src = SDK;
    s.onload = () => (window.PortOne ? ok() : failed());
    s.onerror = failed;
    document.head.append(s);
  });
  return loading;
}

/**
 * 인증 창 띄우기.
 * @param {{storeId: string, channelKey: string, identityVerificationId: string}} request 서버가 정해 준 값
 * @returns {Promise<boolean>} 인증을 마치고 돌아왔으면 true, 화면째 넘어갔으면(휴대폰) false. 그만뒀거나 실패하면 던진다
 */
export async function openIdentity(request) {
  const r = await window.PortOne.requestIdentityVerification({
    ...request,
    redirectUrl: `${window.location.origin}/signup`,
    // KG이니시스 — flgFixedUser 는 꼭 넣어야 한다. FRGNDInfo N: 성별 · 외국인 여부는 쓰지 않으므로 묻지 않게
    bypass: { inicisUnified: { flgFixedUser: "N", FRGNDInfo: "N" } },
  });
  if (!r) return false;
  if (r.code !== undefined) throw new Error(r.message || "인증을 마치지 못했어요");
  return true;
}
