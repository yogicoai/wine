import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { catalogImagesByName } from "@/lib/catalog";
import { outgoing } from "@/lib/scrub";
import { dropPhotosLater, ownerOf } from "@/lib/owner";
import { mine } from "@/lib/records";

export const runtime = "nodejs";

// 세션 단건 조회 (히스토리에서 다시 열기). 보틀렌즈에서는 제 기록만 열리고 지워진다 — id 를 알아도 남의 것은 없다고 답한다
export async function GET(request, { params }) {
  const { id } = await params;
  const db = await getDb();
  if (!db) return NextResponse.json({ error: "DB 미설정" }, { status: 503 });
  let session;
  try {
    session = await db.collection("sessions").findOne({ _id: new ObjectId(id), ...mine(await ownerOf(request)) }, { projection: { owner: 0, expiresAt: 0 } });
  } catch {
    return NextResponse.json({ error: "잘못된 ID" }, { status: 400 });
  }
  if (!session) return NextResponse.json({ error: "없음" }, { status: 404 });
  // 사진 없이 저장된 기록이면 지금 카탈로그 사진으로 채워 연다
  let thumb = session.thumb;
  if (!thumb && session.result?.name) thumb = (await catalogImagesByName([session.result.name])).get(session.result.name) || null;
  return NextResponse.json(outgoing({ session: { ...session, thumb, _id: session._id.toString() } }));
}

// 세션 삭제
export async function DELETE(request, { params }) {
  const { id } = await params;
  const db = await getDb();
  if (!db) return NextResponse.json({ deleted: false, noDb: true });
  try {
    const gone = await db.collection("sessions").findOneAndDelete({ _id: new ObjectId(id), ...mine(await ownerOf(request)) }, { projection: { thumb: 1 } });
    if (gone) dropPhotosLater([gone]);
  } catch {
    return NextResponse.json({ error: "잘못된 ID" }, { status: 400 });
  }
  return NextResponse.json({ deleted: true });
}
