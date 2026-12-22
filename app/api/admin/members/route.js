// 어드민 회원 목록 — ?q=닉네임 · ?status=active|suspended. 가입이 닫혀 있으면 무엇이 모자란지도 알려 준다(값은 내보내지 않는다)

import { NextResponse } from "next/server";
import { denyUnlessAdmin } from "@/whisky/lib/server/admin";
import { listMembers } from "@/whisky/lib/server/members";
import { signupMissing } from "@/whisky/lib/server/login";

export async function GET(request) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const sp = new URL(request.url).searchParams;
  try {
    const [list, missing] = await Promise.all([listMembers({ q: sp.get("q") || "", status: sp.get("status") || "" }), signupMissing()]);
    return NextResponse.json({ ...list, missing });
  } catch (e) {
    console.error("[admin/members]", e);
    return NextResponse.json({ error: "DB 에 연결할 수 없어요" }, { status: 503 });
  }
}
