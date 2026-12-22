import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { ownScope, stamp } from "@/lib/appProfile";
import { catalogImagesByName } from "@/lib/catalog";
import { outgoing } from "@/lib/scrub";
import { dropPhotosLater, ownerOf } from "@/lib/owner";
import { MAX_SESSIONS, fitThumb, makeRoom, mine, ownerStamp, tooBig, trimSessions } from "@/lib/records";

export const runtime = "nodejs";

// 스캔 기록은 앱마다 따로 본다 — 맥주 앱에 와인 스캔이 남아 있으면 안 된다.
// 상한(최근 40개)도 앱별로 센다. 안 그러면 한 앱이 다른 앱의 기록을 밀어낸다.
// 보틀렌즈는 거기에 사람마다 나눈다 — 상한도 한 사람 것 안에서 센다(lib/owner.js · lib/records.js)
const MINE = (me) => ({ ...ownScope("category", "result.category"), ...mine(me) });

// 최근 세션 목록
export async function GET(request) {
  const db = await getDb();
  if (!db) return NextResponse.json({ sessions: [], noDb: true });
  const me = await ownerOf(request);
  const sessions = await db
    .collection("sessions")
    .find(MINE(me), { projection: { "result.history": 0, "result.story": 0, owner: 0, expiresAt: 0 } })
    .sort({ createdAt: -1 })
    .limit(MAX_SESSIONS)
    .toArray();
  // 사진 없이 저장된 기록은 지금 카탈로그 사진으로 채워 보여 준다 (lib/catalog.js catalogImagesByName)
  const images = await catalogImagesByName(sessions.filter((s) => !s.thumb).map((s) => s.result?.name));
  return NextResponse.json(
    outgoing({
      sessions: sessions.map((s) => ({
        ...s,
        _id: s._id.toString(),
        thumb: s.thumb || images.get(s.result?.name) || null,
      })),
    })
  );
}

// 세션 저장
export async function POST(request) {
  const db = await getDb();
  if (!db) return NextResponse.json({ saved: false, noDb: true });
  const { result, thumb, demo } = await request.json();
  const me = await ownerOf(request, { create: true });
  if (me && tooBig(result)) return NextResponse.json({ saved: false, error: "남기기에는 너무 큰 결과입니다." }, { status: 413 });
  const doc = {
    result,
    thumb: (me ? fitThumb(thumb) : thumb) || null,
    demo: !!demo,
    createdAt: new Date(),
    ...stamp(result?.category || null),
    ...ownerStamp(me),
  };
  const { insertedId } = await db.collection("sessions").insertOne(doc);

  // 상한 초과분 정리 (이 앱의 기록 안에서만, 보틀렌즈는 이 사람의 기록 안에서만)
  dropPhotosLater(await trimSessions(db, MINE(me)));
  if (me?.guest) await makeRoom(db, "sessions");

  return NextResponse.json({ saved: true, id: insertedId.toString() });
}
