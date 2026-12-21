"use client";
import { t } from "@/lib/i18n";

// 술 고르기 줄(보틀렌즈) — 위스키는 따로 된 화면이라 고르면 그리로 넘어간다. 위스키 화면에도 같은 줄이 있다(whisky/components/CatTabs.js).
export default function CatTabs({ cat, all = true, narrow = false, onPick }) {
  const tabs = [...(all ? [[null, "전체"]] : []), ["wine", "와인"], ["sake", "사케"], ["whisky", "위스키"]];
  return (
    <nav className={`chips cat-tabs ${narrow ? "page-narrow" : ""}`} aria-label={t("술 고르기")}>
      {tabs.map(([key, label]) => (
        <button key={label} className={`chip ${cat === key ? "is-on" : ""}`} aria-pressed={cat === key} onClick={() => onPick(key)}>
          {t(label)}
        </button>
      ))}
    </nav>
  );
}
