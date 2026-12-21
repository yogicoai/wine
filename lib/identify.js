// 라벨 1차 판독 — "제품명"만 뽑아 카탈로그 조회에 사용한다.
// 카탈로그에 있으면 본 분석을 건너뛰므로 스캔 원가가 63원 → 수 원 수준으로 떨어진다.
//
// 2026-11-30 Haiku 4.5 → Opus 5.5 — "사진을 찍어 올리면 정확도가 떨어진다"는 클라이언트 피드백.
// 카탈로그가 8천 종을 넘으면서 대부분의 사진 스캔이 이 판독 한 번으로 어떤 술을 보여 줄지 정해진다.
// Opus 5.5 는 생각을 가장 짧게(effort low) 해도 그림 · 글자 판독이 이전 세대 최고 설정보다 정확하다.
// 생각은 끌 수 없고 그 토큰도 max_tokens 에 들어가므로 상한을 300 → 4,000 으로 올렸다(실제로 쓰는 만큼만 낸다).
// 같은 날 원어 이름(original)도 읽게 했다 — 라벨은 맞게 읽어도 한글 표기(군트룸/군트럼)가 DB 와 어긋나
// 카탈로그를 비껴갔다. 찾는 순서는 lib/catalog.js resolveLabel.
import Anthropic from "@anthropic-ai/sdk";
import { readApiKey, createMessage, refused } from "./claude";

export const IDENTIFY_DEFAULT = "claude-opus-5-5";

const IDENTIFY_PROMPT = `이 술 라벨 사진에서 제품을 식별해 JSON 하나만 출력하세요. 설명·코드펜스 없이 JSON만.

{
  "readable": true|false,        // 라벨 글자를 읽을 수 있으면 true
  "name": "제품명 (라벨 표기 그대로, 한국에서 통용되는 표기가 있으면 그것으로. 연도 제외)",
  "original": "라벨에 로마자(영문 등)로 적힌 제품명 그대로 (예: Louis Guntrum Dry Riesling). 연도 제외, 로마자 표기가 없으면 null",
  "category": "wine|sake|whisky|other 중 하나 — 위스키(버번·스카치·싱글몰트 등)면 whisky, 일본 술(니혼슈)이면 sake",
  "vintage": "연도 4자리 또는 null",
  "confidence": 0-100            // 제품 특정에 대한 확신도
}

주의: 추측하지 마세요. 라벨이 흐리거나 브랜드를 특정할 수 없으면 readable=false, confidence를 낮게 주세요.`;

export function identifyEnabled() {
  return process.env.PRESCAN !== "0" && !!readApiKey();
}

export async function identifyLabel(base64) {
  const model = (process.env.IDENTIFY_MODEL || IDENTIFY_DEFAULT).trim();
  const effort = (process.env.IDENTIFY_EFFORT || "low").trim();
  const client = new Anthropic({ apiKey: readApiKey() });

  const response = await createMessage(
    client,
    {
      model,
      max_tokens: 4000,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: base64 } },
            { type: "text", text: IDENTIFY_PROMPT },
          ],
        },
      ],
    },
    { effort }
  );

  // 거절되면 판독 없이 본 분석으로 넘어간다(부르는 쪽이 잡는다)
  if (refused(response)) throw new Error("판독 모델이 거절함");

  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("판독 응답 파싱 실패");

  const parsed = JSON.parse(text.slice(start, end + 1));
  return {
    ...parsed,
    usage: {
      inputTokens: response.usage?.input_tokens || 0,
      outputTokens: response.usage?.output_tokens || 0,
      model,
    },
  };
}
