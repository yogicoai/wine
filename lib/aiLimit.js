// 보틀렌즈 — AI(라벨 · 메뉴판 사진 판독, 우리 DB 에 없는 술 분석)를 부르는 횟수를 막는다.
//   ① 아이디마다 한 달 AI_FREE_PER_MONTH(20)번 무료 — 2026-12-30 사용자 "월 20회 무료로 푼다"(lib/aiCost.js).
//      회원은 계정, 손님은 기기 쿠키(lib/owner.js)로 센다. 처음 찍는 손님에게는 여기서 쿠키를 준다 —
//      IP 로 세면 휴대폰 통신망처럼 여러 사람이 IP 하나를 같이 쓰는 곳에서 남의 횟수에 막힌다.
//   ② 한 곳(IP) 전체는 하루 AI_PER_DAY(100)번 — 쿠키를 지우거나 계정을 바꿔 가며 부르는 것을 막는다.
//      위스키 렌즈의 라벨 찍기에 있던 장치(하루 40번)를 합치면서 옮겼고(2026-12-21), 처음에는 이것만 있었다.
// 세는 것: 라벨 사진 · 메뉴판 사진 · 우리 DB 에 없는 이름의 분석. DB 에 있는 술을 이름으로 여는 것은 AI 를 부르지 않아 세지 않는다.
// 누구인지는 되돌릴 수 없게 섞어서, 달(①) · 날(②)마다 문서 하나로만 남긴다(ai_usage). 관리 화면 "AI 비용" 탭이 이번 달 것을 센다.
import crypto from "node:crypto";
import { getDb } from "./mongodb";
import { BOTTLE } from "./appProfile";
import { AI_FREE_PER_MONTH } from "./aiCost";
import { ownerOf } from "./owner";

export const AI_PER_DAY = 100;

const mix = (v) => crypto.createHash("sha256").update(v).digest("hex").slice(0, 16);

/** 이번 호출까지 세고, 넘었으면 화면에 보여 줄 말을 돌려준다(아니면 null). 보틀렌즈가 아니면 세지 않는다 */
export async function aiLimit(request) {
  if (!BOTTLE) return null;
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
  const kst = new Date(Date.now() + 9 * 3600 * 1000).toISOString(); // 한국 날짜
  const day = kst.slice(0, 10);
  const month = kst.slice(0, 7);
  try {
    const db = await getDb();
    if (!db) return null;
    const bump = async (_id) => {
      const doc = await db
        .collection("ai_usage")
        .findOneAndUpdate({ _id }, { $inc: { n: 1 }, $setOnInsert: { at: new Date() } }, { upsert: true, returnDocument: "after" });
      return (doc?.value ?? doc)?.n || 0;
    };
    // ② 한 곳 전체(문서 이름은 12-21 때와 같다)
    if ((await bump(`${day}|${mix(`bottle-ai:${ip}`)}`)) > AI_PER_DAY) {
      return `오늘은 더 분석할 수 없습니다(하루 ${AI_PER_DAY}번). 이름으로 찾으면 바로 볼 수 있습니다.`;
    }
    // ① 아이디마다 한 달
    const me = await ownerOf(request, { create: true });
    if (!me?.id || me.id === "-") return null;
    const n = await bump(`${month}|${me.guest ? "g" : "m"}:${mix(`bottle-ai:${me.id}`)}`);
    if (n > AI_FREE_PER_MONTH) {
      return `이번 달 무료 분석 ${AI_FREE_PER_MONTH}번을 다 썼어요. 다음 달 1일에 다시 쓸 수 있어요. 이름으로 찾으면 바로 볼 수 있어요.`;
    }
    return null;
  } catch {
    return null; // DB 가 잠깐 안 되면 막지 않는다 — 찍기가 멈추는 쪽이 더 나쁘다
  }
}
