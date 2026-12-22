// 로그아웃 — 이 기기의 로그인만 푼다. 서버에 닿지 못해도 쿠키는 지운다.

import { NextResponse } from "next/server";
import { clearSession, endSession } from "@/whisky/lib/server/session";

export async function POST(request) {
  await endSession(request).catch((e) => console.error("[logout]", e.message));
  return clearSession(NextResponse.json({ ok: true }));
}
