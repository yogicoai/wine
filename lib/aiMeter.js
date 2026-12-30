// AI 를 부를 때마다 실제로 쓴 토큰을 달 · 단계 · 모델마다 더해 둔다(ai_cost, 보틀렌즈만).
// 관리 화면 "실제 가격리스트"가 이 값으로 1회 실측 비용과 이번 달 실제 비용을 내고, 어떤 모델로 불렸는지도 보여 준다.
// 사람은 남기지 않는다 — 달 · 단계 · 모델마다 합계 문서 하나. 응답을 보낸 뒤에 쓴다(after).
import { after } from "next/server";
import { getDb } from "./mongodb";
import { BOTTLE } from "./appProfile";

/**
 * @param {"identify"|"analyze"|"menu"} kind  라벨 읽기 · 새로 정리(목록에 없는 술) · 메뉴판 읽기
 * @param {{inputTokens?: number, outputTokens?: number, cacheReadTokens?: number, cacheWriteTokens?: number, webSearches?: number, model?: string}} usage
 * @param {string} [model]
 */
export function meterAi(kind, usage, model) {
  if (!BOTTLE || !usage) return;
  const name = String(model || usage.model || "unknown");
  const month = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 7); // 한국 달
  const run = async () => {
    try {
      const db = await getDb();
      if (!db) return;
      await db.collection("ai_cost").updateOne(
        { _id: `${month}|${kind}|${name}` },
        {
          $inc: { n: 1, input: usage.inputTokens || 0, output: usage.outputTokens || 0, cacheRead: usage.cacheReadTokens || 0, cacheWrite: usage.cacheWriteTokens || 0, web: usage.webSearches || 0 },
          $set: { month, kind, model: name, at: new Date() },
        },
        { upsert: true }
      );
    } catch {
      // 기록이 안 돼도 분석은 멈추지 않는다
    }
  };
  try {
    after(run);
  } catch {
    run(); // 요청 밖(스크립트)에서 불렸을 때
  }
}
