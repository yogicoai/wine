import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { STATUSES, toCellarDoc, buildTasteProfile } from "@/lib/cellar";
import { ownScope, stamp } from "@/lib/appProfile";
import { catalogImagesByName } from "@/lib/catalog";
import { outgoing } from "@/lib/scrub";
import { ownerOf } from "@/lib/owner";
import { MAX_CELLAR, fitThumb, makeRoom, mine, ownerStamp, tooBig } from "@/lib/records";

export const runtime = "nodejs";

const serialize = (d) => ({ ...d, _id: d._id.toString() });

// 셀러도 앱마다 따로 본다 — 와인 셀러가 맥주 앱의 취향으로 학습되면 안 된다.
// 보틀렌즈는 거기에 사람마다 나눈다(lib/owner.js · lib/records.js)
const MINE = (me) => ({ ...ownScope("category"), ...mine(me) });

// 셀러 목록 + 취향 프로필
export async function GET(request) {
  const db = await getDb();
  if (!db) return NextResponse.json({ items: [], taste: null, noDb: true });
  const me = await ownerOf(request);

  const items = await db
    .collection("cellar")
    .find(MINE(me), { projection: { result: 0, owner: 0, expiresAt: 0 } }) // 목록에선 전체 결과 스냅샷 제외 (용량)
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

  const { result, thumb, ...body } = await request.json();
  const status = Object.hasOwn(STATUSES, body.status) ? body.status : "have";
  if (!result?.name) {
    return NextResponse.json({ error: "분석 결과가 필요합니다." }, { status: 400 });
  }

  const me = await ownerOf(request, { create: true });
  if (me && tooBig(result)) return NextResponse.json({ error: "담기에는 너무 큰 결과입니다." }, { status: 413 });

  const col = db.collection("cellar");
  // 같은 술이라도 다른 앱 · 다른 사람의 항목과 합치지 않는다
  const existing = await col.findOne({
    name: result.name,
    vintage: result.vintage || null,
    ...MINE(me),
  });

  if (existing) {
    const bottles = status === "have" ? (existing.bottles || 0) + 1 : existing.bottles;
    await col.updateOne(
      { _id: existing._id },
      { $set: { status, bottles, updatedAt: new Date(), ...ownerStamp(me) } }
    );
    return NextResponse.json({ saved: true, id: existing._id.toString(), merged: true, bottles });
  }

  if (me && (await col.countDocuments(MINE(me), { limit: MAX_CELLAR })) >= MAX_CELLAR) {
    return NextResponse.json({ error: `셀러에는 ${MAX_CELLAR}종까지 담을 수 있습니다.` }, { status: 400 });
  }
  const { insertedId } = await col.insertOne({
    ...toCellarDoc(result, { thumb: me ? fitThumb(thumb) : thumb, status }),
    ...stamp(),
    ...ownerStamp(me),
  });
  if (me?.guest) await makeRoom(db, "cellar");
  return NextResponse.json({ saved: true, id: insertedId.toString(), merged: false });
}
