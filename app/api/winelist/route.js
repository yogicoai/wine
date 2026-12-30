import { NextResponse } from "next/server";
import { hasApiKey } from "@/lib/claude";
import { readWineList, enrichWineList, sortByValue } from "@/lib/wineList";
import { aiLimit } from "@/lib/aiLimit";
import { meterAi } from "@/lib/aiMeter";
import { scrubSource } from "@/lib/scrub";
import { ESTIMATE_ONLY } from "@/lib/appProfile";
import { recordWanted } from "@/lib/wanted";

export const runtime = "nodejs";
// 2026-11-30 60 → 300 — 메뉴판 읽기도 Opus 5.5 로 올라가 60초가 빠듯할 수 있다(Pro 플랜, app/api/analyze 와 같은 이유)
export const maxDuration = 300;

// 와인 리스트 한 장 → 항목별 대조 결과
//
// 비용은 판독 모델(IDENTIFY_MODEL) 1회뿐이다. 항목이 10개든 30개든 호출 수는 그대로다.
// 대조(카탈로그·평점)와 시세는 AI를 쓰지 않는다.
export async function POST(request) {
  try {
    const { image } = await request.json();
    if (!image) return NextResponse.json({ error: "이미지가 필요합니다." }, { status: 400 });
    if (!hasApiKey()) {
      return NextResponse.json({ error: "API 키가 설정되지 않았습니다." }, { status: 503 });
    }

    const over = await aiLimit(request);
    if (over) return NextResponse.json({ error: over }, { status: 429 });

    const { readable, items, usage, currency, currencyKnown } = await readWineList(image);
    meterAi("menu", usage); // 실제 가격리스트(관리 화면)용
    console.log(
      `[winelist] ${usage.model} | in ${usage.inputTokens} / out ${usage.outputTokens} | ${items.length}개 판독`
    );

    if (!readable || !items.length) {
      return NextResponse.json({ readable: false, items: [], usage });
    }

    const enriched = await enrichWineList(items, { currency });

    // 못 찾은 항목을 기록한다 — 다음에 카탈로그에 넣을 목록이 여기서 나온다.
    // 기록 실패가 사용자 응답을 막을 이유는 없다.
    try {
      await recordWanted(
        enriched.filter((i) => !i.known).map((i) => ({ name: i.name, vintage: i.vintage, price: i.price })),
        "winelist"
      );
    } catch (err) {
      console.warn("[winelist] 미매칭 기록 실패:", err.message);
    }

    return NextResponse.json({
      readable: true,
      currency,
      currencyKnown,
      // 보틀렌즈는 메뉴판에 적힌 순서 그대로, 화면이 쓰는 것만(판매처 이름은 지우고) 내보낸다
      items: ESTIMATE_ONLY
        ? enriched.map(({ result, ...it }) => scrubSource({ ...it, type: result?.type || null, priceBand: result?.priceBand || null }))
        : sortByValue(enriched),
      counts: {
        total: enriched.length,
        known: enriched.filter((i) => i.known).length,
        priced: enriched.filter((i) => i.markup).length,
      },
      usage,
    });
  } catch (err) {
    const status = err?.status;
    let message = "리스트를 읽지 못했습니다.";
    if (status === 401) message = "API 키가 올바르지 않습니다.";
    else if (status === 429) message = "요청 한도를 초과했습니다. 잠시 후 다시 시도하세요.";
    else if (err?.message) message = err.message;
    console.error("[winelist]", err);
    return NextResponse.json({ error: message }, { status: status && status >= 400 ? status : 500 });
  }
}
