// 어드민 공유방 댓글 — 한 글의 댓글 목록(GET ?post=) · 지우기(DELETE ?id=&post=). 글 숨기기 · 지우기는 ../route.js.
// 화면은 whisky/components/admin/AdminBoard.js. 회원이 제 댓글을 지우는 것은 app/api/board/[id]/comments.

import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { denyUnlessAdmin } from "@/whisky/lib/server/admin";
import { deleteComment, listComments } from "@/whisky/lib/server/board";

export async function GET(request) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const post = new URL(request.url).searchParams.get("post") || "";
  try {
    const items = (await listComments(post)).map(({ _id, ...c }) => ({ id: _id, ...c }));
    return NextResponse.json({ items });
  } catch (e) {
    console.error("[admin/board/comments]", e);
    return NextResponse.json({ error: "DB 에 연결할 수 없어요" }, { status: 503 });
  }
}

export async function DELETE(request) {
  const denied = await denyUnlessAdmin();
  if (denied) return denied;
  const sp = new URL(request.url).searchParams;
  try {
    // 쓴 사람(memberId) 없이 부르면 어드민으로 지운다 — 글의 댓글 수도 하나 줄인다
    if (!(await deleteComment(sp.get("id") || ""))) return NextResponse.json({ error: "없는 댓글이에요" }, { status: 404 });
    const post = sp.get("post");
    if (post) revalidatePath(`/board/${post}`);
    revalidatePath("/board");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[admin/board/comments]", e);
    return NextResponse.json({ error: "지우지 못했어요" }, { status: 503 });
  }
}
