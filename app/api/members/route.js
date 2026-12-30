// 가입 마치기 — 프로필(닉네임 · 색 · 취향)을 받아 회원을 만들고 로그인시킨다.
// 카카오 로그인 · 약관 동의 · 만 19세 본인인증을 마친 사람만(가입하는 중 쿠키로 안다) — whisky/lib/server/signups.js.

import { NextResponse } from "next/server";
import { createMember, publicMember, InputError } from "@/whisky/lib/server/members";
import { dropSignup, enter, signupOf } from "@/whisky/lib/server/signups";
import { signupOpen } from "@/whisky/lib/server/login";

export async function POST(request) {
  try {
    if (!(await signupOpen())) return NextResponse.json({ error: "회원 가입은 준비 중이에요" }, { status: 503 });
    const signup = await signupOf(request);
    if (!signup) return NextResponse.json({ error: "시간이 지났어요. 처음부터 다시 로그인해 주세요" }, { status: 404 });
    const member = await createMember(signup, await request.json());
    await dropSignup(signup);
    return await enter(request, NextResponse.json({ member: publicMember(member), next: signup.next }, { status: 201 }), member);
  } catch (e) {
    if (e instanceof InputError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("[members]", e.message);
    return NextResponse.json({ error: "지금은 가입할 수 없어요. 잠시 뒤 다시 해 주세요" }, { status: 503 });
  }
}
