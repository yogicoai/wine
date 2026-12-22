import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import { profileFromAnswers, questionsFor, describe } from "@/lib/taste";
import { APP_CATEGORIES, DEFAULT_CATEGORY } from "@/lib/appProfile";
import { ownerOf } from "@/lib/owner";
import { ownerStamp } from "@/lib/records";

export const runtime = "nodejs";

// 취향 문답 답변 보관.
// 보틀렌즈는 회원 · 손님마다 따로 둔다(lib/owner.js) — 화면이 보내는 owner 는 보지 않는다.
// 로그인이 없는 앱은 사용자 구분이 되지 않으므로 기기당 하나로 본다.
// (클라이언트가 보내는 owner 값 = 브라우저에 저장된 임의 식별자)
//
// 답변은 주종별로 따로 둔다 — 네 앱이 DB 하나를 함께 쓰므로,
// 맥주 앱의 답이 와인 앱의 답을 덮어쓰면 안 된다.
const DEFAULT_OWNER = "local";

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const category = params.get("category") || DEFAULT_CATEGORY;
  const questions = questionsFor(category);

  const db = await getDb();
  if (!db) return NextResponse.json({ questions, answers: null, noDb: true });
  const owner = (await ownerOf(request))?.id || params.get("owner") || DEFAULT_OWNER;

  const doc = await db.collection("preferences").findOne({ owner, category });
  const profile = doc?.answers ? profileFromAnswers(doc.answers, category) : null;

  return NextResponse.json({
    questions,
    answers: doc?.answers || null,
    profile,
    summary: describe(profile),
  });
}

export async function PUT(request) {
  const db = await getDb();
  if (!db) return NextResponse.json({ saved: false, noDb: true });

  const body = await request.json().catch(() => ({}));
  const me = await ownerOf(request, { create: true });
  const owner = me?.id || body.owner || DEFAULT_OWNER;
  const category = APP_CATEGORIES.includes(body.category) ? body.category : DEFAULT_CATEGORY;

  // 아는 문항의 O/X만 받는다
  const valid = {};
  for (const q of questionsFor(category)) {
    const pick = body.answers?.[q.id];
    if (pick === "yes" || pick === "no") valid[q.id] = pick;
  }

  await db.collection("preferences").updateOne(
    { owner, category },
    {
      $set: { owner, category, answers: valid, updatedAt: new Date(), ...ownerStamp(me) },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true }
  );

  const profile = profileFromAnswers(valid, category);
  return NextResponse.json({ saved: true, answers: valid, profile, summary: describe(profile) });
}
