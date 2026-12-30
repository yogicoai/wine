// 어드민 실제 가격리스트 — 지금 쓰는 AI 모델(Vercel 값이 있으면 그 값, 없으면 코드 기본값),
// 이번 달 무료 횟수 사용(ai_usage), 실제로 쓴 토큰(ai_cost — 달 · 단계 · 모델마다 합계, lib/aiMeter.js).
// 값을 고치지 않는다. 모델 이름 · 생각 깊이만 내보내고 키는 내보내지 않는다.

import { NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/whisky/lib/server/admin";
import { env } from "@/lib/env";
import { IDENTIFY_DEFAULT } from "@/lib/identify";
import { getDb } from "@/lib/mongodb";
import { AI_FREE_PER_MONTH } from "@/lib/aiCost";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  // 읽는 법은 lib/identify.js(판독 · 메뉴판) · lib/claude.js(본 분석)와 같게
  const models = {
    identify: { model: (process.env.IDENTIFY_MODEL || IDENTIFY_DEFAULT).trim(), effort: (process.env.IDENTIFY_EFFORT || "low").trim(), set: !!process.env.IDENTIFY_MODEL },
    analyze: { model: env("CLAUDE_MODEL", "claude-opus-5-5"), effort: env("CLAUDE_EFFORT") || "medium", set: process.env.CLAUDE_MODEL != null },
    deepSearch: env("DEEP_SEARCH") === "1",
  };
  const month = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 7);
  let usage = null;
  let meter = [];
  try {
    const db = await getDb();
    const [row] = await db
      .collection("ai_usage")
      .aggregate([
        { $match: { _id: { $regex: `^${month}\\|` } } }, // 달 문서만(날 문서는 "2026-12-30|…")
        { $group: { _id: null, people: { $sum: 1 }, calls: { $sum: { $min: ["$n", AI_FREE_PER_MONTH] } }, full: { $sum: { $cond: [{ $gte: ["$n", AI_FREE_PER_MONTH] }, 1, 0] } } } },
      ])
      .toArray();
    usage = { month, people: row?.people || 0, calls: row?.calls || 0, full: row?.full || 0 };
    meter = (await db.collection("ai_cost").find({}, { projection: { _id: 0, month: 1, kind: 1, model: 1, n: 1, input: 1, output: 1, cacheRead: 1, cacheWrite: 1, web: 1 } }).sort({ month: -1 }).limit(500).toArray()).map((r) => ({
      month: r.month,
      kind: r.kind,
      model: r.model,
      n: r.n || 0,
      input: r.input || 0,
      output: r.output || 0,
      cacheRead: r.cacheRead || 0,
      cacheWrite: r.cacheWrite || 0,
      web: r.web || 0,
    }));
  } catch (e) {
    console.error("[admin/ai]", e);
  }
  return NextResponse.json({ models, month, usage, meter });
}
