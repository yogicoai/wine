// 보틀렌즈 — 한 곳(IP)에서 하루에 AI 를 부르는 횟수를 막는다. 위스키 렌즈의 라벨 찍기에 있던 장치를(하루 40번) 합치면서 옮겼다(2026-12-21).
// 로그인이 없어 주소를 아는 사람은 누구나 유료 분석을 부를 수 있다. 와인 · 사케까지 함께 세므로 100번으로 넓혔다.
// 세는 것: 라벨 사진 · 메뉴판 사진 · 우리 DB 에 없는 이름의 분석. DB 에 있는 술을 이름으로 여는 것은 AI 를 부르지 않아 세지 않는다.
// IP 는 되돌릴 수 없게 섞어서, 하루에 문서 하나로만 남긴다(winelens.ai_usage).
import crypto from "node:crypto";
import { getDb } from "./mongodb";
import { BOTTLE } from "./appProfile";

export const AI_PER_DAY = 100;

/** 이번 호출까지 세고, 넘었으면 화면에 보여 줄 말을 돌려준다(아니면 null). 보틀렌즈가 아니면 세지 않는다 */
export async function aiLimit(request) {
  if (!BOTTLE) return null;
  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
  const day = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); // 한국 날짜
  const who = crypto.createHash("sha256").update(`bottle-ai:${ip}`).digest("hex").slice(0, 16);
  try {
    const db = await getDb();
    if (!db) return null;
    const doc = await db
      .collection("ai_usage")
      .findOneAndUpdate({ _id: `${day}|${who}` }, { $inc: { n: 1 }, $setOnInsert: { at: new Date() } }, { upsert: true, returnDocument: "after" });
    const n = (doc?.value ?? doc)?.n || 0;
    return n > AI_PER_DAY ? `오늘은 더 분석할 수 없습니다(하루 ${AI_PER_DAY}번). 이름으로 찾으면 바로 볼 수 있습니다.` : null;
  } catch {
    return null; // DB 가 잠깐 안 되면 막지 않는다 — 찍기가 멈추는 쪽이 더 나쁘다
  }
}
