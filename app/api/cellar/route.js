import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { toCellarDoc, buildTasteProfile } from "@/lib/cellar";
import { ownScope, stamp } from "@/lib/appProfile";
import { catalogImagesByName } from "@/lib/catalog";
import { outgoing } from "@/lib/scrub";

export const runtime = "nodejs";

const serialize = (d) => ({ ...d, _id: d._id.toString() });

// 셀러도 앱마다 따로 본다 — 와인 셀러가 맥주 앱의 취향으로 학습되면 안 된다
const MINE = () => ownScope("category");

// 셀러 목록 + 취향 프로필
export async function GET() {
  const db = await getDb();
  if (!db) return NextResponse.json({ items: [], taste: null, noDb: true });

  const items = await db
    .collection("cellar")
    .find(MINE(), { projection: { result: 0 } }) // 목록에선 전체 결과 스냅샷 제외 (용량)
    .sort({ updatedAt: -1 })
    .limit(200)
    .toArray();

  // 사진 없이 담긴 술은 지금 카탈로그 사진으로 채워 보여 준다(기록과 같은 이유 — lib/catalog.js)
  const images = await catalogImagesByName(items.filter((d) => !d.thumb).map((d) => d.name));
  return NextResponse.json(
    outgoing({
      items: items.map((d) => serialize({ ...d, thumb: d.thumb || images.get(d.name) || null })),
      taste: buildTasteProfile(items),
    })
  );
}

// 셀러에 담기 (같은 술이면 병 수만 증가)
export async function POST(request) {
  const db = await getDb();
  if (!db) return NextResponse.json({ saved: false, noDb: true });

  const { result, thumb, status = "have" } = await request.json();
  if (!result?.name) {
    return NextResponse.json({ error: "분석 결과가 필요합니다." }, { status: 400 });
  }

  const col = db.collection("cellar");
  // 같은 술이라도 다른 앱의 항목과 합치지 않는다
  const existing = await col.findOne({
    name: result.name,
    vintage: result.vintage || null,
    ...MINE(),
  });

  if (existing) {
    const bottles = status === "have" ? (existing.bottles || 0) + 1 : existing.bottles;
    await col.updateOne(
      { _id: existing._id },
      { $set: { status, bottles, updatedAt: new Date() } }
    );
    return NextResponse.json({ saved: true, id: existing._id.toString(), merged: true, bottles });
  }

  const { insertedId } = await col.insertOne({
    ...toCellarDoc(result, { thumb, status }),
    ...stamp(),
  });
  return NextResponse.json({ saved: true, id: insertedId.toString(), merged: false });
}
