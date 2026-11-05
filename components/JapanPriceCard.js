"use client";
import { t } from "@/lib/i18n";
import { rakutenSearchUrl } from "@/lib/rakuten";

// 일본 현지 가격과 구매처 (웹 조사, 2026-11).
//
// 한국 판매가와 나란히 두지 않고 따로 적는다. 관세·주세·운임이 붙기 전 값이라
// 바로 비교하면 국내가가 비싸 보이기만 하고 실제로 살 수 있는 값도 아니다.
// 그래서 원화로 바꾸지 않고 엔화 그대로, "참고"로 적는다.
//
// 실제로 연 페이지에서 읽은 값만 들어 있다. 값이 없으면 이름과 찾아보기 길만 보여 준다.
const fmtYen = (n) => `¥${Number(n).toLocaleString("ko-KR")}`;

function taxLabel(v) {
  if (v === true) return t("세금 포함");
  if (v === false) return t("세금 별도");
  return null;
}

export default function JapanPriceCard({ info }) {
  if (!info) return null;
  const prices = Array.isArray(info.prices) ? info.prices : [];
  const buy = Array.isArray(info.buy) ? info.buy : [];
  if (!prices.length && !buy.length && !info.nameJa) return null;
  // 상품을 콕 집지 못했어도 일본어 이름이 있으면 검색으로 찾아볼 수 있다
  const search = !buy.length && info.nameJa ? rakutenSearchUrl(info.nameJa) : null;
  const seen = prices[0]?.seenAt || null;

  return (
    <div className="card">
      <div className="card-title">{t("일본 현지가 · 참고")}</div>

      {info.nameJa && (
        <div className="jp-name">
          {info.nameJa}
          {info.breweryJa ? ` · ${info.breweryJa}` : ""}
        </div>
      )}

      {prices.map((p, i) => (
        <div className="jp-row" key={i}>
          <b>{fmtYen(p.yen)}</b>
          <span>
            {[`${p.volumeMl}ml`, p.kind === "msrp" ? t("희망소매가") : t("판매가"), taxLabel(p.taxIncluded)].filter(Boolean).join(" · ")}
          </span>
          {p.url && (
            <a href={p.url} target="_blank" rel="noreferrer">
              {p.seller || t("출처")}
            </a>
          )}
        </div>
      ))}

      {buy.map((b, i) => (
        <a className="product-page" href={b.url} target="_blank" rel="noreferrer" key={i}>
          {t("{site}에서 보기", { site: b.site })}
        </a>
      ))}
      {search && (
        <a className="product-page" href={search} target="_blank" rel="noreferrer">
          {t("일본 라쿠텐에서 찾아보기")}
        </a>
      )}

      <div className="shop-note">
        {t("관세와 주세가 붙기 전 일본 값이라 국내 판매가와 바로 비교할 수 없습니다.")}
        {seen ? ` ${t("{d} 확인", { d: seen })}` : ""}
      </div>
    </div>
  );
}
