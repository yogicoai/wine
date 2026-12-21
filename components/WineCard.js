"use client";
import { PRICE_BANDS } from "@/lib/curation";
import { lightOf, kindBottle, PRICE_BAND_ONLY, ESTIMATE_ONLY } from "@/lib/appProfile";
import { t, fmtWon, fmtWonBand } from "@/lib/i18n";

// 술 카드 — 위스키 렌즈 WhiskyCard 와 같은 모양(밝은 디자인: 와인 · 사케).
// 그 술 색이 옅게 깔린 판 위에 병, 아래에 이름 · 종류 · 보통 가격(데일리샷 매장 값의 가운데, 없으면 가격대) · 별점(데일리샷).
// 판매처 사진은 흰 바탕이라 곱하기로 판 색에 녹인다. 사진이 없으면 종류 대표 병(배경 없음).
// item 은 lib/browse.js 모양. rank 를 주면 왼쪽 위에 순위.

const kindOf = (item) => (lightOf(item.category)?.kinds || []).find((k) => new RegExp(k.term).test(`${item.type || ""} ${item.name}`));
const kindLabel = (item) => kindOf(item)?.label;
const bandLabel = (n) => PRICE_BANDS.find((b) => b.band === n)?.label;

/** 가격대 — 보틀렌즈는 추정치라고 밝힌다("추정 2~5만원") */
export const bandText = (n) => {
  const label = bandLabel(n);
  return label ? (ESTIMATE_ONLY ? t("추정 {b}", { b: t(label) }) : t(label)) : null;
};

// 판에 깔 색 — 술 색이 DB 에 없으면(와인 대부분) 종류 카드 색으로. 앱 색으로 채우면 화이트 와인까지 분홍 판이 된다
export const liquidOf = (item) => item.liquidColor || kindOf(item)?.color || "#ece8e1";

export default function WineCard({ item, rank = null, onOpen }) {
  const bottle = item.image ? null : kindBottle(item);
  return (
    <button className="wcard" onClick={() => onOpen?.(item)}>
      <span className={`wcard-shot ${bottle ? "is-cut" : ""}`} style={{ "--liquid": liquidOf(item) }}>
        {(item.image || bottle) && <img src={item.image || bottle} alt="" loading="lazy" decoding="async" />}
        {rank && <span className="wcard-rank">{rank}</span>}
      </span>
      <strong className="wcard-name">{item.name}</strong>
      <span className="wcard-meta">
        {[
          kindLabel(item) && t(kindLabel(item)),
          // 와인 앱은 "3만원대"까지만(PRICE_BAND_ONLY)
          item.price ? `${item.priceChannel === "cross" ? t("직구") + " " : ""}${PRICE_BAND_ONLY ? fmtWonBand(item.price) : fmtWon(item.price)}` : item.priceBand && bandText(item.priceBand),
        ].filter(Boolean).join(" · ")}
      </span>
      {item.rating ? (
        <span className="wcard-rate">
          ★ {item.rating}
          <small> · {t("후기 {n}", { n: item.reviews.toLocaleString() })}</small>
        </span>
      ) : null}
    </button>
  );
}
