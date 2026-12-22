import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { recordRating, removeRating } from "@/lib/ratings";
import { STATUSES } from "@/lib/cellar";
import { ownScope } from "@/lib/appProfile";
import { outgoing } from "@/lib/scrub";
import { dropPhotosLater, ownerOf } from "@/lib/owner";
import { mine } from "@/lib/records";

export const runtime = "nodejs";

// 다른 앱 · 다른 사람의 셀러 항목은 건드리지 않는다 (id 를 알아도 마찬가지)
const mineOf = async (request) => ({ ...ownScope("category"), ...mine(await ownerOf(request)) });

async function collection() {
  const db = await getDb();
  return db ? db.collection("cellar") : null;
}

function oid(id) {
  try {
    return new ObjectId(id);
  } catch {
    return null;
  }
}

// 상세 (결과 스냅샷 포함)
export async function GET(request, { params }) {
  const { id } = await params;
  const col = await collection();
  if (!col) return NextResponse.json({ error: "DB 미설정" }, { status: 503 });
  const _id = oid(id);
  if (!_id) return NextResponse.json({ error: "잘못된 ID" }, { status: 400 });

  const item = await col.findOne({ _id, ...(await mineOf(request)) }, { projection: { owner: 0, expiresAt: 0 } });
  if (!item) return NextResponse.json({ error: "없음" }, { status: 404 });
  return NextResponse.json(outgoing({ item: { ...item, _id: item._id.toString() } }));
}

// 수정 — 병 수/상태/목표가, 그리고 테이스팅 노트 추가
export async function PATCH(request, { params }) {
  const { id } = await params;
  const col = await collection();
  if (!col) return NextResponse.json({ saved: false, noDb: true });
  const _id = oid(id);
  if (!_id) return NextResponse.json({ error: "잘못된 ID" }, { status: 400 });

  const MINE = await mineOf(request);
  const body = await request.json();
  const set = { updatedAt: new Date() };
  const ops = { $set: set };

  if (typeof body.bottles === "number") set.bottles = Math.max(0, body.bottles);
  if (Object.hasOwn(STATUSES, body.status)) set.status = body.status;
  if ("priceTarget" in body) set.priceTarget = body.priceTarget ? Number(body.priceTarget) : null;

  // 테이스팅 노트 — 마신 날짜·별점·느낀 향·메모
  if (body.note) {
    const note = {
      date: String(body.note.date || new Date().toISOString()).slice(0, 10),
      rating: Number(body.note.rating) || null,
      aroma: (Array.isArray(body.note.aroma) ? body.note.aroma : []).slice(0, 8).map((a) => String(a).slice(0, 40)),
      text: String(body.note.text || "").slice(0, 1000),
      createdAt: new Date(),
    };
    ops.$push = { notes: { $each: [note], $slice: -100 } }; // 한 병에 최근 100개까지
    if (note.rating) set.rating = note.rating; // 최신 별점을 대표값으로 (취향 프로필 재료)
    // 마셨으면 재고 1병 차감, 0이 되면 '마신 술'로 이동
    if (body.note.consumed) {
      const cur = await col.findOne({ _id, ...MINE }, { projection: { bottles: 1 } });
      const left = Math.max(0, (cur?.bottles || 0) - 1);
      set.bottles = left;
      if (!left) set.status = "drunk";
    }
  }

  const hit = await col.updateOne({ _id, ...MINE }, ops);
  if (!hit.matchedCount) return NextResponse.json({ error: "없음" }, { status: 404 });
  const updated = await col.findOne({ _id }, { projection: { result: 0, owner: 0, expiresAt: 0 } });

  // 별점이 바뀌었으면 집단 평점에도 반영한다 (다른 사람의 결과 화면에 평균으로 나타난다)
  if (set.rating) await recordRating(updated, set.rating);

  return NextResponse.json(outgoing({ saved: true, item: { ...updated, _id: updated._id.toString() } }));
}

export async function DELETE(request, { params }) {
  const { id } = await params;
  const col = await collection();
  if (!col) return NextResponse.json({ deleted: false, noDb: true });
  const _id = oid(id);
  if (!_id) return NextResponse.json({ error: "잘못된 ID" }, { status: 400 });
  // 다른 앱 · 다른 사람의 항목은 지워지지 않는다 — 지운 척하지 않고 없다고 답한다
  const gone = await col.findOneAndDelete({ _id, ...(await mineOf(request)) }, { projection: { thumb: 1 } });
  if (!gone) return NextResponse.json({ deleted: false, error: "없음" }, { status: 404 });
  dropPhotosLater([gone]);
  await removeRating(id); // 항목이 사라졌으면 표도 회수한다
  return NextResponse.json({ deleted: true });
}
