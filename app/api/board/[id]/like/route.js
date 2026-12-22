// 좋아요 — 회원만, 한 번 더 누르면 취소.

import { NextResponse } from "next/server";
import { memberOf } from "@/whisky/lib/server/session";
import { toggleLike } from "@/whisky/lib/server/board";

export async function POST(request, { params }) {
  const { id } = await params;
  try {
    const member = await memberOf(request);
    if (!member) return NextResponse.json({ error: "회원만 누를 수 있어요" }, { status: 401 });
    // 글 · 댓글과 같이 이용 정지된 계정은 막는다(관리 화면 '회원' → 이용 정지)
    if (member.status === "suspended") return NextResponse.json({ error: "이용이 정지된 계정이에요" }, { status: 403 });
    const r = await toggleLike(id, member._id);
    return r ? NextResponse.json(r) : NextResponse.json({ error: "없는 글이에요" }, { status: 404 });
  } catch (e) {
    console.error("[board like]", e);
    return NextResponse.json({ error: "잠시 뒤 다시 해 주세요" }, { status: 503 });
  }
}
