"use client";
import { catOf } from "@/lib/cats";
import { UI } from "@/lib/appProfile";
import Icon from "./Icon";

// 주종 엠블럼 — public/icons/cat/*.png (금박 인그레이빙 세트)
// 이미지가 없는 주종은 기존 이모지로 대체한다.
const HAS_IMAGE = new Set([
  "wine",
  "sake",
  "whisky",
  "traditional",
  "beer",
  "brandy",
  "baijiu",
  "tequila",
  "rum",
  "gin",
  "soju",
  "makgeolli",
  "vodka",
  "liqueur",
  "spirits",
]);

// 밝은 디자인은 선 아이콘 — 위의 금박 그림은 어두운 바탕용이라 흰 바탕에서 거의 보이지 않는다(2026-12-21)
const VESSEL = { wine: "wine", sake: "sake", whisky: "whisky", beer: "beer", traditional: "tradition", makgeolli: "tradition" };

export default function CatIcon({ category, size = 22, className = "" }) {
  if (UI === "light") {
    return <Icon name="glass" vessel={VESSEL[category] || (category ? "spirits" : undefined)} size={size} stroke={size > 60 ? 0.9 : 1.6} className={`cat-line ${className}`} />;
  }
  const cat = catOf(category);
  const key = HAS_IMAGE.has(category) ? category : null;

  if (!key) {
    return (
      <span className={className} style={{ fontSize: size * 0.9, lineHeight: 1 }}>
        {cat.icon}
      </span>
    );
  }

  return (
    <img
      className={`cat-icon ${className}`}
      src={`/icons/cat/${key}.png`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
    />
  );
}
