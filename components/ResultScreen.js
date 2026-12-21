"use client";
import { useEffect, useState, Fragment } from "react";
import { catOf } from "@/lib/cats";
import { servingPlan } from "@/lib/serving";
import { bandOf } from "@/lib/curation";
import { priceTrend } from "@/lib/cellar";
import Sparkline from "./Sparkline";
import { priceLabel, globalLabel, jpyInWon, JPY_RATE_AS_OF, priceAge, asOfLabel, priceTrust } from "@/lib/priceInfo";
import { glasswareFor } from "@/lib/glassware";
import { gearFor } from "@/lib/gear";
import Flag from "./Flag";
import useActiveTimers from "./useActiveTimer";
import { startTimer, clearTimer, progressOf, formatRemain } from "@/lib/timer";
import { t, fmtWon, fmtWonBand, fmtWonBandRange } from "@/lib/i18n";
import { resultLayout, kindBottle, PRICE_BAND_ONLY, ESTIMATE_ONLY } from "@/lib/appProfile";
import { scrubSource } from "@/lib/scrub";
import Radar from "./Radar";
import CatIcon from "./CatIcon";
import CellarActions from "./CellarActions";
import TimerVisual from "./TimerVisual";
import MixGuide from "./MixGuide";
import ScrollTop from "./ScrollTop";
import ShareCard from "./ShareCard";
import VintageCompare from "./VintageCompare";
import NearbyPlaces from "./NearbyPlaces";
import SakenowaCard from "./SakenowaCard";
import JapanPriceCard from "./JapanPriceCard";
import CommunityRating from "./CommunityRating";

// 판매처 조회 — 히어로의 대표 이미지와 구매 정보 카드가 같은 결과를 쓴다.
// 두 곳에서 따로 부르면 같은 요청이 두 번 나가고, 화면마다 다른 상품이 잡힐 수 있다.
function useShopItems(name, keyword, dailyshotId = null) {
  const cleaned = (name || "").replace(/\s*\([^)]*\)\s*/g, " ").trim(); // 괄호 병기 제거
  const noYear = cleaned.replace(/\b(19|20)\d{2}\b/g, "").replace(/\s+/g, " ").trim();
  // AI가 준 국내 통용 표기 → 이름 → 연도 제거 이름 순으로 시도
  const candidates = [...new Set([keyword, cleaned, noYear].filter(Boolean))];
  // 카탈로그와 이어진 술은 데일리샷 상품 번호로 먼저 묻는다 — 이름으로 찾다 "구로 기리시마 EX"에 "구로 기리시마 720ml"
  // 값이 붙었고, 첫 후보가 색인에 없으면 10초 넘게 걸렸다(2026-10-29). 번호로 못 찾을 때만 이름 후보로 물러선다
  const ask = (q, i) => `/api/shop?q=${encodeURIComponent(q)}${i === 0 && dailyshotId ? `&ds=${dailyshotId}` : ""}`;
  const [state, setState] = useState({ loading: true, items: null, noApi: false });

  useEffect(() => {
    if (!candidates.length) return setState({ loading: false, items: [], noApi: false });
    let alive = true;
    setState({ loading: true, items: null, noApi: false });
    (async () => {
      for (const [i, q] of candidates.entries()) {
        try {
          const d = await fetch(ask(q, i)).then((r) => r.json());
          if (!alive) return;
          if (d.noApi) return setState({ loading: false, items: null, noApi: true });
          if (d.items?.length) {
            return setState({
              loading: false,
              items: d.items,
              noApi: false,
              reference: d.reference || null,
              // 보통 가격(매장 값의 가운데) · 가장 많이 몰린 만원대 · 최저가에서 뺀 튀는 값 수(2026-10-29)
              typical: d.typical || null,
              typicalBand: d.typicalBand ?? null,
              typicalBandCount: d.typicalBandCount ?? null,
              outliers: d.outliers || 0,
              // pickup(국내 매장 픽업) | cross(해외직구 — 매장 픽업 판매처가 없는 술)
              channel: d.channel || "pickup",
              sampled: d.sampled || d.items.length,
              // 값이 어디서 왔는지 — 화면이 기준을 밝힐 수 있어야 한다
              source: d.source || null,
              // 값이 어떻게 움직였나. 점이 둘 이상 쌓이면 그래프가 나타난다.
              history: d.history || null,
              // 판매처에 물어 확인한 값인가. 아니면 "최저가"라고 부르지 않는다.
              verified: !!d.verified,
              // 그 값을 파는 매장. 링크를 눌러 상품 페이지를 열면 다른 값이
              // 떠 있는 것이 보통이라 — 그쪽은 가까운 매장 값을 띄운다 —
              // 어디 값인지 밝혀 두지 않으면 우리 숫자가 틀린 것처럼 보인다.
              lowSeller: d.lowSeller || null,
              lowRegion: d.lowRegion || null,
            });
          }
          // 가격은 못 가져와도 살 곳은 안다 — 다른 후보를 더 볼 것 없이 링크로 끝낸다
          if (d.retired) {
            return setState({
              loading: false,
              items: [],
              noApi: false,
              searchUrl: d.searchUrl,
              // 값은 못 가져와도 상품 페이지와 "온라인으로 살 수 있는가"는 안다
              productUrl: d.productUrl || null,
              onlineSale: !!d.onlineSale,
              onlineShops: d.onlineShops || null,
            });
          }
        } catch {
          /* 다음 후보 시도 */
        }
      }
      if (alive) setState({ loading: false, items: [], noApi: false });
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidates.join("|"), dailyshotId]);

  return { ...state, query: candidates[0] || "" };
}

// "3만원대" — 가장 많이 몰린 만원대. 1만원 밑은 "1만원 미만"
const bandWord = (b) => (b == null ? null : b <= 0 ? t("1만원 미만") : t("{b}만원대", { b }));

// 구매 정보 — 데일리샷 매장 값(보통 가격 · 가장 싼 곳) + Wine-Searcher.
// 네이버쇼핑 링크는 뺐다(2026-10-29) — 쇼핑 검색 주소가 "접속이 일시적으로 제한되었습니다" 화면으로 막힌다.
function PurchaseCard({ shop }) {
  const state = shop;
  const query = shop.query;
  if (!query) return null;
  const wsLink = `https://www.wine-searcher.com/find/${encodeURIComponent(query)}`;
  // 보통 가격과 다른, 지나치게 싼 값을 뺀 가장 싼 곳
  const cheaper = state.typical && state.reference && state.reference < state.typical ? state.reference : null;

  return (
    <div className="card">
      <div className="card-title">{t("구매 정보")}</div>
      {state.loading && (
        <div className="shop-list" aria-label={t("판매처를 찾는 중")}>
          {[0, 1, 2].map((i) => (
            <div className="shop-item skel" key={i}>
              <span className="sk sk-img" />
              <span className="sk-lines">
                <span className="sk sk-line" />
                <span className="sk sk-line short" />
              </span>
              <span className="sk sk-price" />
            </div>
          ))}
        </div>
      )}
      {/* 기준 최저가 — 셀러 가치·가격 이력·특가 알림이 쓰는 것과 같은 값.
          아래 목록은 바로 살 수 있는 판매처를 앞세운 순서라 가격순이 아니므로,
          "얼마짜리 술인가"는 여기서 따로 알려 준다. */}
      {/* 보통 가격 — 매장 값의 가운데(2026-10-29). 가장 싼 한 곳은 잘못 올린 값 · 떨이일 수 있어
          (에셈베 로제: 157곳 중 135곳이 3만~4만원인데 한 곳이 15,000원) 크게 쓰지 않고 아래 줄에 작게 둔다 */}
      {!state.loading && state.typical && (
        <div className="shop-ref">
          <div>
            <b>{fmtWon(state.typical)}</b>
            <span>{state.channel === "cross" ? t("해외직구 보통 가격") : t("보통 가격")}</span>
          </div>
          <em>
            {state.channel === "cross"
              ? state.sampled > 1
                ? t("해외직구 판매처 {n}곳 판매가의 가운데 값", { n: state.sampled })
                : t("해외직구 판매처 한 곳의 값")
              : state.typicalBandCount && state.sampled > 1
                ? t("전국 {n}곳 중 {k}곳이 {b}", { n: state.sampled, k: state.typicalBandCount, b: bandWord(state.typicalBand) })
                : state.sampled > 1
                  ? t("전국 {n}곳 판매가의 가운데 값", { n: state.sampled })
                  : t("판매처 한 곳의 값입니다 · 매장 픽업가")}
            {cheaper && (
              <>
                <br />
                {state.lowRegion
                  ? t("가장 싼 곳 {p} · {where} {seller}", { p: fmtWon(cheaper), where: state.lowRegion, seller: state.lowSeller || "" })
                  : t("가장 싼 곳 {p}", { p: fmtWon(cheaper) })}
              </>
            )}
          </em>
        </div>
      )}
      {!state.loading && !state.typical && state.reference && (
        <div className="shop-ref">
          <div>
            <b>{fmtWon(state.reference)}</b>
            <span>{t("기준 최저가")}</span>
          </div>
          <em>
            {/* 데일리샷은 세는 것이 다르다. 검색 결과 몇 건이 아니라 이 술을
                실제로 파는 가게가 몇 곳이냐다. 백 곳이 파는 값은 시세지만 한
                곳뿐인 값은 그 가게 값일 뿐이라, 그 숫자를 그대로 보여 준다. */}
            {state.source === "dailyshot"
              ? !state.verified || !state.sampled
                ? t("데일리샷 판매가 · 매장과 시기에 따라 달라집니다")
                : state.sampled > 1
                  ? state.lowRegion
                    ? t("전국 {n}곳 중 최저가 · {where} 매장 픽업가", {
                        n: state.sampled,
                        where: state.lowRegion,
                      })
                    : t("전국 {n}곳 판매 중 최저가 · 매장 픽업가", { n: state.sampled })
                  : t("판매처 한 곳의 값입니다 · 매장 픽업가")
              : state.source === "11st"
                ? t("11번가 {n}건 기준 · 매장 픽업가가 섞여 있습니다", { n: state.sampled })
                : state.source === "danawa"
                  ? t("다나와 {n}건 기준 · 매장 픽업가가 섞여 있습니다", { n: state.sampled })
                  : t("판매 중인 {n}건 기준 · 소용량·미끼 상품 제외", { n: state.sampled })}
          </em>
        </div>
      )}

      {!state.loading && state.items?.length > 0 && (
        <div className="shop-list">
          {state.items.map((it, i) => (
            <a className="shop-item" key={i} href={it.link} target="_blank" rel="noreferrer">
              {it.image && <img className="shop-img" src={it.image} alt="" />}
              <div>
                <div className="shop-name">{it.title}</div>
                <div className="shop-mall">{it.mall}</div>
              </div>
              {it.price && (
                <div className="shop-price">
                  {fmtWon(it.price)}<small>{state.typical ? t("보통 가격") : t("판매가")}</small>
                </div>
              )}
            </a>
          ))}
        </div>
      )}
      {!state.loading && !state.items?.length && state.noApi && (
        <div className="shop-note">
          {t("11번가 오픈 API 키(ELEVENST_KEY)를 설정하면 실제 판매가가 여기 표시됩니다. 네이버 쇼핑 검색 API는 2026년 7월에 종료됐습니다.")}
        </div>
      )}
      {/* 판매처 목록이 없을 때 "아래 목록은…"이라고 적으면 가리킬 목록이 없다.
          가격을 못 가져오는 상황에서도 살 곳은 알려 줄 수 있으므로 링크는 남긴다. */}
      {!state.loading && !state.items?.length && !state.noApi && (
        <div className="shop-note">
          {t("지금은 판매처 가격을 자동으로 가져올 수 없습니다. 아래에서 바로 찾아보실 수 있습니다.")}
        </div>
      )}
      {/* 전통주만 통신판매가 허용된다. 그 술에서만 "지금 주문할 수 있다"고 말할 수 있고,
          나머지는 링크를 잘 걸어도 그 페이지에서 결제가 되지 않는다. */}
      {!state.loading && state.onlineSale && state.onlineShops?.length > 0 && (
        <>
          <div className="online-ok">{t("이 술은 온라인으로 주문할 수 있습니다")}</div>
          <div className="online-list">
            {state.onlineShops.map((s2, i) => (
              <a className="online-shop" key={i} href={s2.url} target="_blank" rel="noreferrer">
                <b>{s2.name}</b>
                <span>{s2.note}</span>
              </a>
            ))}
          </div>
        </>
      )}

      {/* 네이버쇼핑 카탈로그 상품 주소(productUrl)는 걸지 않는다 — 쇼핑 주소가 접속 제한 화면으로 막힌다(2026-10-29) */}

      <div className="shop-note">
        {/* 데일리샷은 이름·도수·용량을 맞춰 고른 한 건을 준다. 목록이 아니라
            한 줄이므로 "아래 목록은 가격순이 아니라…앞세운 순서입니다"라고 하면
            가리킬 목록이 없다. 그 자리에는 그 값이 무엇인지를 적는다. */}
        {state.source === "dailyshot" && (
          <>
            {state.typical && state.channel === "cross"
              ? t("국내 매장 픽업 판매처가 없어 해외직구 값을 보여 드려요. 해외 판매처가 직접 보내며 받는 분의 개인통관부호가 필요하고, 관세·배송 조건은 판매처마다 다릅니다.")
              : state.typical
              ? t("보통 가격은 이 술을 파는 매장 값의 한가운데입니다. 가장 싼 곳은 품절과 지나치게 싼 값(보통 가격의 60% 밑 — 잘못 올린 값일 수 있음)을 빼고 골랐어요. 링크를 열면 가까운 매장 값이 떠서 다를 수 있습니다.")
              : state.verified
                ? state.lowSeller
                  ? t(
                      "전국 매장 중 가장 싼 {where} {seller}의 값입니다. 링크를 열면 가까운 매장 값이 떠서 이 숫자와 다를 수 있습니다 — 매장을 바꿔 고르면 됩니다.",
                      { where: state.lowRegion || "", seller: state.lowSeller }
                    )
                  : t("전국 매장 판매가 중 가장 낮은 값입니다. 일반 주류는 온라인 주문 후 매장 픽업(스마트오더) 방식으로 구매할 수 있습니다.")
                : t("데일리샷에 올라온 판매가입니다. 지금 파는 매장을 확인하지 못해 실제 구매가는 다를 수 있습니다.")}
            {" · "}
          </>
        )}
        {state.source !== "dailyshot" && state.items?.length > 0 && (
          <>
            {t("아래 목록은 가격순이 아니라, 로그인 없이 바로 구매 가능한 판매처를 앞세운 순서입니다. 일반 주류는 온라인 주문 후 매장 픽업(스마트오더) 방식으로 구매할 수 있습니다. 가격은 판매처 사정에 따라 달라질 수 있습니다.")}
            {" · "}
          </>
        )}
        <a className="shop-more" href={wsLink} target="_blank" rel="noreferrer">Wine-Searcher</a>
      </div>
    </div>
  );
}

// 페어링 음식 → 실제 구매 가능한 상품 조회 ("오늘의 안주" 차별화 기능)
function usePairingProducts(pairs) {
  const keywords = (pairs || []).map((p) => p.shopKeyword || p.food).filter(Boolean);
  const key = keywords.join("|");
  const [map, setMap] = useState(null); // { 키워드: item|null }

  useEffect(() => {
    setMap(null);
    if (keywords.length < 2) return;
    let alive = true;
    const qs = keywords.map((k) => `q=${encodeURIComponent(k)}`).join("&");
    fetch(`/api/shop?type=food&${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (alive && d.results) {
          setMap(Object.fromEntries(d.results.map((r) => [r.q, r.item])));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const found = map ? keywords.map((k) => map[k]).filter(Boolean) : [];
  return {
    map,
    total: found.reduce((sum, it) => sum + (it.price || 0), 0),
    count: found.length,
  };
}

// 잔·도구 사진 한 벌.
//
// 예전에는 "결과 화면마다 호출이 늘 이유가 없다"며 걸지 않았다. 그때는 쇼핑
// 검색 API 였고 값도 함께 받아 왔다. 지금은 이미지 검색이라 무료이고 일주일을
// 묵혀 쓰므로, 이름만 적힌 줄에 사진을 붙이는 값어치가 호출 비용보다 크다.
function useGoodsImages(keywords) {
  const key = (keywords || []).join("|");
  const [map, setMap] = useState(null);

  useEffect(() => {
    setMap(null);
    if (!key) return;
    let alive = true;
    const qs = key.split("|").map((k) => `q=${encodeURIComponent(k)}`).join("&");
    fetch(`/api/shop?type=goods&${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (alive && d.results) setMap(Object.fromEntries(d.results.map((r) => [r.q, r.item])));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);

  return map;
}

// 사진이 있으면 사진을, 없거나 죽었으면 원래 쓰던 그림글자를 보여 준다.
//
// 죽었다는 표시를 참·거짓이 아니라 "어느 주소가 죽었는지"로 들고 있는다.
// 참·거짓으로 두면 사진이 새로 와도 죽은 채로 남고, 반대로 주소가 바뀌었는데
// 표시가 남아 멀쩡한 사진을 안 그리는 일이 생긴다.
function GoodsShot({ item, emoji }) {
  const src = item?.image || null;
  const [dead, setDead] = useState(null);
  if (!src || dead === src) return <div className="emo">{emoji}</div>;
  return (
    <img
      key={src}
      className="goods-shot"
      src={src}
      alt=""
      loading="lazy"
      onError={() => setDead(src)}
    />
  );
}

/**
 * 잔·도구를 사러 가는 줄.
 *
 * 잔은 술이 아니라 온라인 판매에 아무 제한이 없다. 그래서 여기서는 링크가
 * 곧 구매다. 파는 상품을 실제로 찾았으면 값과 이름을 보여 주고 그 상품으로
 * 바로 보낸다 — "부르고뉴 와인잔 찾아보기"보다 "잘토 버건디 와인잔 59,000원"이
 * 훨씬 명확하다.
 *
 * 다만 용품 색인이 105건뿐이라 대부분은 못 찾는다. 그럴 때 억지로 비슷한
 * 것을 붙이면 부르고뉴 잔을 찾는 사람에게 샴페인 잔이 가므로, 못 찾으면
 * 하던 대로 검색으로 보낸다.
 */
function GoodsBuy({ item, keyword }) {
  if (item?.link && item?.price) {
    return (
      <a className="glass-buy has-price" href={item.link} target="_blank" rel="noreferrer">
        <span className="goods-name">{item.title}</span>
        <b>{fmtWon(item.price)}</b>
      </a>
    );
  }
  return (
    <a
      className="glass-buy"
      href={`https://www.coupang.com/np/search?q=${encodeURIComponent(keyword)}`}
      target="_blank"
      rel="noreferrer"
    >
      {t("{n} 찾아보기", { n: keyword })}
    </a>
  );
}

const GLASS_EMOJI = { wine: "🍷", sake: "🍶", whisky: "🥃" };

// 무슨 잔에 마실 것인가 — 술을 산 뒤에야 궁금해지는데 물어볼 데가 마땅치 않다.
// 잔 이름만 알려 주면 소용이 없으므로, 모양과 이유를 함께 적고 살 수 있는 곳까지 잇는다.
function GlasswareCard({ result }) {
  const { glasses, tip } = glasswareFor(result);
  const shots = useGoodsImages((glasses || []).map((g) => g.shopKeyword).filter(Boolean));
  if (!glasses.length) return null;

  return (
    <div className="card">
      <div className="card-title">{t("어떤 잔에")}</div>
      <div className="pair-list">
        {glasses.map((g) => (
          <div className="pair" key={g.key}>
            <GoodsShot item={shots?.[g.shopKeyword]} emoji={GLASS_EMOJI[result.category] || "🥂"} />
            <div className="pair-body">
              <b>{t(g.name)}</b>
              <span>
                {t(g.shape)} — {t(g.why)}
              </span>
              <GoodsBuy item={shots?.[g.shopKeyword]} keyword={g.shopKeyword} />
            </div>
          </div>
        ))}
      </div>
      {tip && <div className="tip-line">✦ {t(tip)}</div>}
    </div>
  );
}

// 잔 다음은 도구 — 디캔터·아이스볼·도쿠리처럼 술맛을 실제로 바꾸는 것만 권한다.
// 규칙으로 고르므로(lib/gear.js) 분석 비용이 없고, 권할 게 없는 술은 카드 자체가 뜨지 않는다.
function GearCard({ result }) {
  const { items, tip } = gearFor(result);
  const shots = useGoodsImages((items || []).map((g) => g.shopKeyword).filter(Boolean));
  if (!items.length) return null;

  return (
    <div className="card">
      <div className="card-title">{t("곁들일 도구")}</div>
      <div className="pair-list">
        {items.map((g) => (
          <div className="pair" key={g.key}>
            <GoodsShot item={shots?.[g.shopKeyword]} emoji={g.emoji} />
            <div className="pair-body">
              <b>{t(g.name)}</b>
              <span>{t(g.why)}</span>
              <GoodsBuy item={shots?.[g.shopKeyword]} keyword={g.shopKeyword} />
            </div>
          </div>
        ))}
      </div>
      {tip && <div className="tip-line">✦ {t(tip)}</div>}
    </div>
  );
}

function PairingCard({ pairs, tip, avoid }) {
  const { map, total, count } = usePairingProducts(pairs);

  return (
    <div className="card">
      <div className="card-title">{t("푸드 페어링")}</div>
      <div className="pair-list">
        {pairs.map((p, i) => (
          <div className="pair" key={i}>
            <div className="emo">{p.emoji}</div>
            <div className="pair-body">
              <b>{p.food}</b>
              <span>{p.why}</span>
              {/* 조회 결과를 기다리지 않는다 — 없으면 검색 링크로 바로 내려간다 */}
              <PairingBuy item={map?.[p.shopKeyword || p.food]} keyword={p.shopKeyword || p.food} />
            </div>
          </div>
        ))}
      </div>
      {count >= 2 && (
        <div className="pair-total">
          <span>{t("안주 {n}종 함께 담으면", { n: count })}</span>
          <b>{fmtWon(total)}</b>
        </div>
      )}
      {tip && <div className="tip-line">✦ {tip}</div>}
      {avoid && <div className="avoid-line">✕ {avoid}</div>}
    </div>
  );
}

function PairingBuy({ item, keyword }) {
  const [shotDead, setShotDead] = useState(false);
  const term = keyword || item?.title;
  if (!term) return null;

  // 판매처 정보를 못 가져와도 살 곳까지 끊지는 않는다.
  // 쇼핑 API가 내려간 뒤로 상품 정보가 없으면 링크를 통째로 지우고 있었다 —
  // 안주를 권해 놓고 어디서 사는지는 말하지 않는 셈이었다.
  // 검색 주소는 API가 아니라 그냥 링크라 키도 비용도 들지 않는다.
  if (!item) {
    return (
      <a
        className="pair-buy is-plain"
        href={`https://www.coupang.com/np/search?q=${encodeURIComponent(term)}`}
        target="_blank"
        rel="noreferrer"
      >
        <span className="pair-buy-name">
          {t("{n} 찾아보기", { n: term })}
          <em>{t("쿠팡에서 검색")}</em>
        </span>
      </a>
    );
  }

  // 스마트스토어 링크는 브라우저에서 로그인을 요구 → 로그인 없이 열리는 검색으로 우회
  const href = item.direct
    ? item.link
    : `https://www.coupang.com/np/search?q=${encodeURIComponent(term)}`;
  return (
    <a className="pair-buy" href={href} target="_blank" rel="noreferrer">
      {/* 사진 주소는 남의 서버를 가리킨다. 죽으면 깨진 그림표 대신 아무것도 그리지 않는다 */}
      {item.image && !shotDead && (
        <img src={item.image} alt="" loading="lazy" onError={() => setShotDead(true)} />
      )}
      <span className="pair-buy-name">
        {item.title}
        <em>{item.direct ? item.mall : t("쿠팡에서 검색")}</em>
      </span>
      {item.price && <span className="pair-buy-price">{fmtWon(item.price)}</span>}
    </a>
  );
}

function DrinkWindow({ from, peak, until }) {
  if (!from || !until) return null;
  const f = parseInt(from), u = parseInt(until), p = peak ? parseInt(peak) : null;
  const now = new Date().getFullYear();
  const lo = Math.min(f, now) - 1;
  const hi = Math.max(u, now) + 1;
  const pct = (y) => ((y - lo) / (hi - lo)) * 100;
  return (
    <div className="card">
      <div className="card-title">{t("음용 적기")}</div>
      <div className="window-bar">
        <div className="window-fill" style={{ left: `${pct(f)}%`, right: `${100 - pct(u)}%` }} />
        <div
          style={{
            position: "absolute", top: -5, width: 3, height: 18, background: "#ece4d4",
            borderRadius: 2, left: `${pct(now)}%`,
          }}
          title={t("올해")}
        />
      </div>
      <div className="window-years"><span>{f}</span><span>{u}</span></div>
      {p && <div className="window-peak">{t("피크 {p}년 무렵 · 흰 눈금 = 올해({y})", { p, y: now })}</div>}
    </div>
  );
}

// 유사주 추천 — 카탈로그에 이미 있는 술만 눌러서 볼 수 있게 한다.
// 없는 술을 누르면 새로 분석되어 비용이 발생하므로, 보유분만 링크로 제공한다.
function SimilarCard({ names, category, currentName, onExplore }) {
  const list = Array.isArray(names) ? names : [];
  const [ready, setReady] = useState(null); // 카탈로그에 있는 추천 목록

  useEffect(() => {
    if (!category) return;
    let alive = true;
    const qs = new URLSearchParams({
      names: list.join("|"),
      category,
      exclude: currentName || "",
    });
    fetch(`/api/catalog/similar?${qs}`)
      .then((r) => r.json())
      .then((d) => alive && setReady([...(d.matched || []), ...(d.fromCatalog || [])]))
      .catch(() => alive && setReady([]));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.join("|"), category, currentName]);

  if (!list.length && !ready?.length) return null;

  // 추천받았지만 아직 자료가 없는 술 — 이름만 보여준다
  const readyKeys = new Set((ready || []).map((r) => r.name));
  const notYet = list.filter((n) => !readyKeys.has(n));

  return (
    <div className="card">
      <div className="card-title">{t("이런 술도 좋아하실 거예요")}</div>

      {ready?.length > 0 && (
        <div className="chip-row">
          {ready.map((s, i) => (
            <button className="chip chip-btn" key={i} onClick={() => onExplore?.(s.name)}>
              {s.name} <em>›</em>
            </button>
          ))}
        </div>
      )}

      {notYet.length > 0 && (
        <>
          {ready?.length > 0 && <div className="similar-divider" />}
          <div className="chip-row">
            {notYet.map((n, i) => (
              <span className="chip chip-plain" key={i}>
                {n}
              </span>
            ))}
          </div>
        </>
      )}

      <div className="shop-note">
        {ready?.length > 0
          ? t("› 표시가 있는 술은 눌러서 바로 볼 수 있습니다.")
          : t("아직 상세 자료가 준비되지 않은 술입니다.")}
      </div>
    </div>
  );
}

// 디캔팅·칠링 타이머 — 애호가용 실사용 기능
function ServingTimer({ result }) {
  const [picked, setPicked] = useState(null); // 고른 항목 (아직 시작 전)
  // 진행 중인 타이머는 저장소에 있다 — 화면을 옮기거나 앱을 닫아도 이어진다.
  // 알림은 앱 최상단이 책임지므로 여기서는 보기만 한다(owner 아님).
  const { timers } = useActiveTimers();

  // 준비 시간은 술마다 다르다. 이 술에 필요한 것만 만든다.
  const plan = servingPlan(result);

  // 이 술에서 돌고 있는 준비들. 칠링과 데우기처럼 종류가 다르면 같이 걸어 둘 수 있다.
  const running = timers.filter((t) => t.name === result.name);
  // 저장소는 (이름, 종류)로 하나만 갖는다(lib/timer.js). 그래서 같은 종류의 다른 시간을
  // 함께 내보이면, 두 번째를 누르는 순간 앞엣것이 소리 없이 사라진다 —
  // 보드카의 "냉장 30분"과 "냉동 2시간"이 그렇다. 둘은 함께 하는 준비가 아니라 갈래이므로,
  // 하나가 돌고 있으면 같은 종류는 목록에서 내린다.
  const runningKinds = new Set(running.map((t) => t.kind));
  const available = plan.presets.filter((p) => !runningKinds.has(p.kind));

  if (!plan.presets.length) return null;

  // 고를 것이 하나뿐이면 이미 골라져 있는 것으로 본다 —
  // "시간을 먼저 선택하세요"라는 요구를 사용자에게 떠넘길 이유가 없다.
  const sel = picked ?? (available.length === 1 ? available[0] : null);

  function start() {
    if (!sel) return;
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission();
    }
    startTimer({
      name: result.name,
      kind: sel.kind,
      label: sel.label,
      min: sel.min,
      doneText: sel.done,
      category: result.category,
    });
    setPicked(null);
  }

  return (
    <div className="card">
      <div className="card-title">{t("마시기 전 준비")}</div>

      {/* 이미 돌고 있는 것들 */}
      {running.map((tm) => (
        <div className="timer-run" key={tm.id}>
          <div className="timer-stage">
            <TimerVisual kind={tm.kind} progress={progressOf(tm)} category={result.category} />
          </div>
          <div className="timer-label">{t("{label} 진행 중", { label: t(tm.label) })}</div>
          <div className="timer-clock">{formatRemain(tm.remain)}</div>
          <div className="timer-bar">
            <i style={{ width: `${progressOf(tm) * 100}%` }} />
          </div>
          <button className="timer-cancel" onClick={() => clearTimer(tm.id)}>{t("중단")}</button>
        </div>
      ))}

      {/* 아직 시작하지 않은 것들 — 돌고 있는 것과 함께 걸 수 있다 */}
      {available.length > 0 && (
        <>
          <div
            className="timer-presets"
            style={{ gridTemplateColumns: `repeat(${Math.min(3, available.length)}, 1fr)` }}
          >
            {available.map((p) => (
              <button
                className={`timer-btn ${sel?.min === p.min && sel?.kind === p.kind ? "on" : ""}`}
                key={`${p.kind}-${p.min}`}
                aria-pressed={sel?.min === p.min && sel?.kind === p.kind}
                onClick={() =>
                  setPicked(picked?.min === p.min && picked?.kind === p.kind ? null : p)
                }
              >
                <i className="timer-thumb">
                  <TimerVisual kind={p.kind} progress={0.45} mini category={result.category} />
                </i>
                <b>{t(p.label)}</b>
                <span>{t("{n}분", { n: p.min })}</span>
                <em>{t(p.hint)}</em>
              </button>
            ))}
          </div>

          <button className="btn primary timer-start" disabled={!sel} onClick={start}>
            {sel
              ? t("{label} {n}분 시작", { label: t(sel.label), n: sel.min })
              : t("시간을 선택하세요")}
          </button>
        </>
      )}

      {plan.avoid && <div className="avoid-line">✕ {t(plan.avoid)}</div>}
      {plan.note && <div className="shop-note">{t(plan.note)}</div>}
      {/* 긴 설명 대신 한 줄 — 자세한 동작은 써 보면 안다 */}
      <div className="shop-note">{t("끝나면 알림으로 알려드립니다 · 화면을 옮겨도 이어집니다")}</div>
    </div>
  );
}

// 히어로 대표 이미지.
//
// 판매처에서 찾은 실제 상품 사진을 우선 쓴다. 사용자가 찍은 사진은 조명·각도·배경이
// 제각각이라 대표 컷으로는 약하다. 상품 사진은 대개 흰 배경이라 어두운 카드 위에
// 그대로 올리면 흰 상자처럼 보이므로, 진열장처럼 밝은 판 위에 얹어 의도된 화면으로 만든다.
//
// 상품 사진 → 촬영 사진 → 주종 엠블럼 순으로 내려간다.
function HeroVisual({ result, thumb, shop }) {
  // 어느 사진이 죽었는지를 기억한다.
  //
  // 예전에는 "상품 사진이 실패했다"는 깃발 하나만 두고 내 사진으로 물러섰다.
  // 그런데 내 사진 자리에 들어오는 것도 남의 서버에 있는 주소일 수 있고, 그것이
  // 죽으면 물러설 곳이 없어 깨진 그림표가 그대로 남았다 — 전통술 앱에서
  // 실제로 그랬다. 주소를 하나씩 지워 가며 마지막에는 엠블럼까지 물러선다.
  const [dead, setDead] = useState([]);
  const product = shop.items?.find((it) => it.image)?.image || null;
  const alive = [product, thumb].filter(Boolean).filter((src) => !dead.includes(src));
  const shown = alive[0] || null;
  const usingProduct = !!shown && shown === product;

  // 상품을 찾는 동안 자리를 비워 두면 화면이 튀므로 자리를 잡아 둔다
  if (shop.loading && !thumb) {
    return <div className="hero-visual is-loading" aria-hidden="true" />;
  }

  if (!shown) {
    // 밝은 디자인(와인 · 사케)은 엠블럼 대신 그 종류의 대표 병을 — 실제 상품 사진이 아니라고 밝혀 둔다
    const bottle = kindBottle(result);
    if (bottle) {
      return (
        <>
          <div
            className="hero-visual is-web is-generic"
            style={result.liquidColor ? { "--tint": result.liquidColor } : undefined}
          >
            <img className="hero-shot" src={bottle} alt="" />
          </div>
          <div className="hero-credit">{t("종류 대표 이미지 · 실제 상품 사진이 아닙니다")}</div>
        </>
      );
    }
    // 사진이 없을 때의 자리 — 같은 주종이면 엠블럼이 전부 같아서 목록이 밋밋해진다.
    // 술마다 아는 액체 색을 입혀 최소한 서로 달라 보이게 한다.
    return (
      <div
        className="hero-visual is-emblem"
        style={result.liquidColor ? { "--tint": result.liquidColor } : undefined}
      >
        <CatIcon category={result.category} size={124} className="hero-emblem" />
      </div>
    );
  }

  return (
    <>
      {/* 술 색은 밝은 디자인(app/light.css)이 사진 뒤에 옅게 번지게 쓴다 */}
      {/* is-web — 판매처 · 카탈로그 사진(웹 주소, 대개 흰 바탕). 이름으로 찾아 들어오면 상품 사진이 판매처 사진이 아닌
          기본 사진 자리로 온다. 내가 찍은 사진(data: · blob:)은 실내 배경이 있어 판에 섞지 않는다 */}
      <div
        className={`hero-visual ${usingProduct ? "is-case" : ""} ${/^https?:|^\//.test(shown) ? "is-web" : ""}`}
        style={result.liquidColor ? { "--tint": result.liquidColor } : undefined}
      >
        <img
          className="hero-shot"
          src={shown}
          alt={result.name}
          onError={() => setDead((prev) => (prev.includes(shown) ? prev : [...prev, shown]))}
        />
        {/* 상품 사진을 쓰는 경우, 내가 찍은 사진은 구석에 작게 남긴다 */}
        {usingProduct && thumb && (
          <img className="hero-mine" src={thumb} alt={t("내가 촬영한 사진")} title={t("내가 촬영한 사진")} />
        )}
      </div>
      {/* 우리가 찍은 사진이 아니라는 것을 밝힌다 */}
      {usingProduct && <div className="hero-credit">{t("판매처 제공 이미지")}</div>}
    </>
  );
}

export default function ResultScreen({
  result,
  thumb,
  meta,
  onRescan,
  onExplore,
  onToast,
  onCellarChanged,
  onDeepSearch,
}) {
  // 보틀렌즈 — 예전에 저장된 기록에도 판매처 이름이 남아 있을 수 있어 보여 줄 때도 지운다
  const r = ESTIMATE_ONLY && result ? scrubSource(result) : result;
  // 훅은 조건부로 부를 수 없으므로 이른 반환보다 위에서 부른다.
  // 히어로 이미지와 구매 정보 카드가 이 결과를 함께 쓴다.
  const shop = useShopItems(...(ESTIMATE_ONLY || r?.found === false ? [null] : [r?.name, r?.searchKeyword, r?.dailyshotId]));

  if (!r || r.found === false) {
    // 사진을 찍어서 실패한 것과 이름으로 찾다 실패한 것은 다른 상황이다.
    // 검색 결과를 눌러 온 사람에게 "라벨 전체가 화면에 들어오게 찍으세요"라고
    // 하면 무슨 말인지 알 수 없다 — 찍은 적이 없기 때문이다.
    const byName = !!meta?.byName;
    return (
      <div className="result">
        <div className="notfound">
          {thumb && <img className="notfound-thumb" src={thumb} alt={t("촬영한 사진")} />}
          <h2>{byName ? t("아직 정보가 없는 술입니다") : t("라벨을 읽지 못했습니다")}</h2>
          <p>
            {byName
              ? t("이름만으로는 어떤 제품인지 특정하지 못했습니다. 라벨을 찍으면 그 자리에서 분석해 드립니다.")
              : r?.reason || t("술 라벨이 잘 보이도록 다시 촬영해 주세요.")}
          </p>
          <ul className="notfound-tips">
            {byName ? (
              <>
                <li>{t("판매처가 붙인 별명은 이름만으로 알아보기 어렵습니다")}</li>
                <li>{t("병 앞면 라벨을 찍으면 정확하게 읽습니다")}</li>
              </>
            ) : (
              <>
                <li>{t("라벨 전체가 화면 안에 들어오게 찍어주세요")}</li>
                <li>{t("글자가 흐리면 조금 더 가까이서 찍어주세요")}</li>
                <li>{t("빛 반사가 심하면 각도를 살짝 틀어보세요")}</li>
              </>
            )}
          </ul>
        </div>
        <div className="result-actions">
          <button className="btn primary" onClick={onRescan}>
            {byName ? t("라벨 찍기") : t("다시 스캔")}
          </button>
        </div>
      </div>
    );
  }

  const cat = catOf(r.category);
  const glow = r.liquidColor || "#7a2434";

  // 수확으로 들어온 뼈대 — 이름·주종·가격대·사진은 사실이지만 스토리가 없다.
  // 빈 화면처럼 보이지 않게, 무엇이 없고 어떻게 채우는지 먼저 알린다.
  const partial = !!meta?.partial;

  // ── 결과 화면의 조각들 ──────────────────────────────────
  // 무엇을 먼저 보여 줄지는 술마다 다르다. 와인은 빈티지와 음용 적기가 중요하고,
  // 사케·맥주는 온도와 잔이 먼저다. 그래서 순서를 앱(lib/apps/<키>.js)이 정한다.
  const sections = {
    // 판매처 상품 정보로 넣은 술은 인식(라벨 판독)을 거치지 않아 신뢰도 숫자가 없다 — "–%" 대신 어디서 온 정보인지만
    confidence: r.confidence == null && r.basis ? (
      <div className="card">
        <div className="card-title">{t("정보 출처")}</div>
        <div className="basis">{r.basis}</div>
      </div>
    ) : (
      <div className="card">
        <div className="card-title">{t("인식 신뢰도")}</div>
        <div className="meter-row">
          <div className="meter"><i style={{ width: `${r.confidence ?? 0}%` }} /></div>
          <div className="meter-val">{r.confidence ?? "–"}%</div>
        </div>
        {r.basis && <div className="basis">{r.basis}</div>}
      </div>
    ),
    // 표가 쌓이기 전에는 스스로 나타나지 않는다
    community: <CommunityRating name={r.name} vintage={r.vintage} />,
    // 실시간 시세(priceRange)가 없어도 우리가 매긴 가격대(priceBand)로 보여 준다.
    // 카탈로그에서 연 술도 "얼마쯤 하는 술인가"는 답해야 한다.
    price: (() => {
      const band = bandOf(ESTIMATE_ONLY ? r.priceBand || r.priceTier : r.priceTier || r.priceBand);
      const info = r.priceInfo;
      // 와인 앱은 조사해 둔 시세 범위도 같은 눈금("4~6만원대")으로 낮춘다(PRICE_BAND_ONLY, 2026-11-30)
      const money = ESTIMATE_ONLY ? null : PRICE_BAND_ONLY ? (info ? fmtWonBandRange(info.krwLow, info.krwHigh) : null) : priceLabel(info);
      // 지금 실제로 팔리는 값. 있으면 이것이 답이고, 추정 범위는 물러난다.
      // "8~12만원 · 추정치"보다 "103,000원 · 지금 팔리는 값"이 언제나 낫다.
      // 보통 가격(매장 값의 가운데)이 있으면 그것을 크게 — 가장 싼 한 곳은 튀는 값일 수 있다(2026-10-29)
      const typical = !shop.loading && shop.typical ? shop.typical : null;
      const live = typical || (!shop.loading && shop.reference ? shop.reference : null);
      if (!live && !money && !r.priceRange && !band) return null;
      const dots = ESTIMATE_ONLY ? band?.band : r.priceTier || r.priceBand || band?.band;
      const abroad = globalLabel(info);
      const age = priceAge(info);
      const trust = priceTrust(info);
      // 판매처에 물어 확인한 값도, 조사해 둔 시세 범위도 없고 우리가 매긴 가격대나 어림한 범위뿐인 경우.
      // 이때의 숫자는 판매가가 아니라 추정치다 — 제목부터 그렇게 부른다.
      const estimateOnly = !live && !money;
      return (
        <div className="card">
          {/* 확인한 값만 "최저가"라고 부른다. 판매처에 못 물어본 값은 대표가라
              정가에 가깝고, 그것을 최저가라고 하면 실제로 살 때 더 싼 곳을
              놓치게 만든다. */}
          <div className="card-title">
            {PRICE_BAND_ONLY
              ? live && shop.channel === "cross" ? t("해외직구 가격대") : estimateOnly ? t("예상 가격대") : t("가격대")
              : typical ? (shop.channel === "cross" ? t("해외직구 보통 가격") : t("보통 가격")) : live ? (shop.verified ? t("최저가") : t("판매가")) : estimateOnly ? t("예상 가격대") : t("시세")}
          </div>
          <div className="price-line">
            {/* 실제 값 → 조사해 둔 시장가 → 대역 순으로 물러선다. 와인 앱은 실제 값도 "3만원대"까지만 */}
            <div className="price-val">
              {live
                ? PRICE_BAND_ONLY ? fmtWonBand(live) : fmtWon(live)
                : ESTIMATE_ONLY && band ? t("추정 {b}", { b: t(band.label) }) : money || r.priceRange || (band ? t(band.label) : t("정보 없음"))}
            </div>
            {/* 실제 값에는 별점을 붙이지 않는다. 추정이 아니라 확인된 값이다 */}
            {!live && dots && (
              <div className="tier">
                {"●".repeat(dots)}{"○".repeat(Math.max(0, 5 - dots))}
              </div>
            )}
          </div>
          {/* 무엇을 기준으로 한 값인지 밝힌다 — 밝히지 않은 숫자는 믿을 수 없는 숫자다.
              와인 앱은 몇 곳의 값인지만 — 가장 싼 곳의 값은 보이지 않는다 */}
          {live && PRICE_BAND_ONLY && (
            <div className="price-basis">
              {shop.channel === "cross"
                ? t("해외직구 판매처 {n}곳 기준 · 관세·배송 별도일 수 있음", { n: shop.sampled || 1 })
                : (shop.sampled || 1) > 1
                  ? t("전국 {n}곳 판매가 기준 · 매장과 시기에 따라 다릅니다", { n: shop.sampled })
                  : t("판매처 한 곳의 값 기준 · 매장과 시기에 따라 다릅니다")}
            </div>
          )}
          {live && !PRICE_BAND_ONLY && (
            <div className="price-basis">
              {typical
                ? [
                    shop.channel === "cross"
                      ? t("해외직구 판매처 {n}곳의 가운데 값 · 관세·배송 별도일 수 있음", { n: shop.sampled || 1 })
                      : shop.typicalBandCount && shop.sampled > 1
                        ? t("전국 {n}곳 중 {k}곳이 {b}", { n: shop.sampled, k: shop.typicalBandCount, b: bandWord(shop.typicalBand) })
                        : t("전국 {n}곳 판매가의 가운데 값", { n: shop.sampled || 1 }),
                    shop.reference && shop.reference < typical ? t("가장 싼 곳 {p}", { p: fmtWon(shop.reference) }) : null,
                    t("오늘 확인"),
                  ].filter(Boolean).join(" · ")
                : shop.source === "dailyshot"
                  ? !shop.verified || !shop.sampled
                    ? t("데일리샷 판매가")
                    : shop.sampled > 1
                      ? t("전국 {n}곳 중 최저가 · 오늘 확인", { n: shop.sampled })
                      : t("판매처 한 곳의 값 · 오늘 확인")
                  : t("판매 중인 {n}건 중 최저가 · 오늘 확인", { n: shop.sampled || 1 })}
            </div>
          )}
          {/* 값이 어떻게 움직였나.
              점이 하나뿐인 동안에는 priceTrend 가 null 을 주므로 아무것도 그리지
              않는다. 이력은 사람이 열어 볼 때마다 하루 한 점씩 쌓이므로, 이 그래프는
              쓰이면서 저절로 자란다. 없는 그래프 자리를 비워 두지 않는 편이 낫다.
              이력은 가장 싼 곳 값으로 쌓인다 — 보통 가격을 크게 쓸 때는 선이 무엇인지 밝힌다 */}
          {live && !PRICE_BAND_ONLY && typical && priceTrend({ priceHistory: shop.history }) && (
            <div className="price-basis">{t("선은 가장 싼 곳 값의 움직임")}</div>
          )}
          {live && !PRICE_BAND_ONLY && <Sparkline trend={priceTrend({ priceHistory: shop.history })} />}
          {/* 실제 값이 있어도 조사해 둔 범위를 함께 두면 "싼 편인가"를 가늠할 수 있다 */}
          {live && money && (
            <div className="price-basis">
              {t("참고 시세 {m}", { m: money })}
              {info.volume ? ` · ${info.volume}` : ""}
            </div>
          )}
          {!live && money && (info.volume || info.basis) && (
            <div className="price-basis">
              {[info.volume, info.basis && t(info.basis)].filter(Boolean).join(" · ")}
            </div>
          )}
          {/* 해외가는 참고로만 — 관세·주세 때문에 국내가와 직접 비교되지 않는다 */}
          {abroad && (
            <div className="price-abroad">
              {/* 사케는 일본이 본토다. "해외"라 부르면 어디인지 흐려진다 */}
              <span>{info?.jpyLow || info?.jpyHigh ? t("일본 현지가") : t("해외 소매가")}</span>
              <b>
                {abroad}
                {/* 엔화만 적으면 계산을 보는 사람에게 떠넘긴다. 얼마쯤인지
                    바로 보이게 원화를 나란히 둔다. */}
                {jpyInWon(info) && <i>{jpyInWon(info)}</i>}
              </b>
              <em>
                {jpyInWon(info)
                  ? t("{d} 환율 기준 · 관세·주세 전", { d: JPY_RATE_AS_OF })
                  : t("관세·주세 전 · 참고용")}
              </em>
            </div>
          )}
          {/* priceNote 는 AI 가 스캔할 때 붙이는 추정치 설명이다 ("대략적인 소매가로,
              매장·시기에 따라 변동이 큽니다"). 확인된 값 바로 밑에 그 말이 붙으면
              방금 보여 준 숫자를 스스로 깎는다. 값이 있으면 물러나야 한다.
              band.note 는 "특별한 자리" 같은 자리값이라 그대로 둔다. */}
          {((!live && r.priceNote) || band?.note) && (
            <div className="price-note">{(!live && r.priceNote) || t(band.note)}</div>
          )}
          {/* "5~10만원" 이 실제로 파는 값처럼 읽히면 안 된다. 가격대는 우리가 매긴 추정치고
              판매가는 판매처마다 다르다. priceNote 가 이미 그 말을 하고 있으면 겹치지 않게 물러난다. */}
          {estimateOnly && !r.priceNote && (
            <div className="price-note">
              {t("실제 판매가가 아니라 우리가 매긴 가격대 추정치입니다. 판매처와 시기에 따라 다릅니다.")}
            </div>
          )}
          {/* 확신이 낮은 값은 낮다고 말한다. 국내에 정식 유통되지 않는 술은
              판매처가 몇 곳뿐이라 정직하게 조사해도 폭이 넓게 나온다.
              그것을 다른 값과 똑같이 보여 주면 사용자를 속이는 셈이다. */}
          {!live && money && trust === "rough" && (
            <div className="price-rough">
              {t("국내 정식 유통이 적어 폭넓게 잡은 추정치입니다")}
            </div>
          )}
          {/* 시세는 늙는다. 오래된 값을 오늘 값인 척 보여 주지 않는다 */}
          {!live && money && age && (
            <div className={`price-asof ${age}`}>
              {age === "stale"
                ? t("{d} · 오래된 값이라 지금과 다를 수 있습니다", { d: asOfLabel(info) })
                : t("{d} · 판매처와 시기에 따라 달라집니다", { d: asOfLabel(info) })}
            </div>
          )}
        </div>
      );
    })(),
    // 일본 현지 평가 — 사케에만 있고, 맞춘 술에만 붙는다
    sakenowa: <SakenowaCard info={r.sakenowa} />,
    // 일본 현지 가격 · 구매처 — 사케 중 찾은 술에만 붙는다
    japan: <JapanPriceCard info={r.japan} />,
    cellar: (
      <CellarActions result={r} thumb={thumb} onToast={onToast} onChanged={onCellarChanged} />
    ),
    // 판매처 목록 · 링크 · 원 단위 값이 전부인 카드라 와인 앱(PRICE_BAND_ONLY)에서는 통째로 뺀다 — 가격대는 위 price 조각이 말한다
    buy: !PRICE_BAND_ONLY && <PurchaseCard shop={shop} />,
    // 온라인으로는 살 수 없는 술이라(전통주 제외) "근처에서 마실 곳"이 실질적인 답이다
    nearby: <NearbyPlaces category={r.category} name={r.name} />,
    vintage: <VintageCompare name={r.name} keyword={r.searchKeyword} currentVintage={r.vintage} />,
    taste: Array.isArray(r.tasteProfile) && r.tasteProfile.length >= 3 && (
      <div className="card">
        <div className="card-title">{t("플레이버 시그니처")}</div>
        <Radar profile={r.tasteProfile} />
        {r.tastingNotes && <p style={{ marginTop: 8 }}>{r.tastingNotes}</p>}
        {/* 품종에서 짐작한 값은 그렇다고 밝힌다 — 실제로 마셔 본 결과처럼 보이면 안 된다 */}
        {r.tasteEstimated && (
          <div className="shop-note">
            {t("품종을 기준으로 짐작한 값입니다. 라벨을 촬영하면 이 술에 맞게 다시 분석합니다.")}
          </div>
        )}
      </div>
    ),
    specs: Array.isArray(r.specs) && r.specs.length > 0 && (
      <div className="card">
        <div className="card-title">{t("제원")}</div>
        <div className="spec-grid">
          {r.specs.map((s, i) => (
            <div className="spec" key={i}><b>{s.label}</b><span>{s.value}</span></div>
          ))}
          {r.ibu != null && <div className="spec"><b>IBU</b><span>{r.ibu}</span></div>}
          {r.srm != null && <div className="spec"><b>SRM</b><span>{r.srm}</span></div>}
        </div>
      </div>
    ),
    window: <DrinkWindow from={r.drinkFrom} peak={r.drinkPeak} until={r.drinkUntil} />,
    history: Array.isArray(r.history) && r.history.length > 0 && (
      <div className="card">
        <div className="card-title">{t("히스토리")}</div>
        <div className="tl">
          {r.history.map((h, i) => (
            <div className="tl-item" key={i}>
              <div className="tl-year">{h.year}</div>
              <div className="tl-event">{h.event}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    story: (
      <>
        {r.story && (
          <div className="card"><div className="card-title">{t("스토리")}</div><p>{r.story}</p></div>
        )}
        {r.winery && (
          <div className="card"><div className="card-title">{t(cat.producerLabel)}</div><p>{r.winery}</p></div>
        )}
      </>
    ),
    pairing: Array.isArray(r.foodPairing) && r.foodPairing.length > 0 && (
      <PairingCard pairs={r.foodPairing} tip={r.pairingTip} avoid={r.avoidPairing} wineName={r.name} />
    ),
    // 점수는 판매처 상품 정보에서 온 것(Vivino 포함)이라 보틀렌즈에는 싣지 않는다
    rating: !ESTIMATE_ONLY && Array.isArray(r.ratings) && r.ratings.length > 0 && (
      <div className="card">
        <div className="card-title">{t("평점")}</div>
        <div className="rating-row">
          {r.ratings.map((rt, i) => (
            <div className="rating" key={i}><b>{rt.score}</b><span>{rt.source}</span></div>
          ))}
        </div>
      </div>
    ),
    serving: (r.servingTemp || r.servingNote || r.aging) && (
      <div className="card">
        <div className="card-title">{t("서빙")}</div>
        <div className="spec-grid">
          {r.servingTemp && <div className="spec"><b>{t("음용 온도")}</b><span>{r.servingTemp}</span></div>}
          {r.aging && <div className="spec"><b>{t("숙성")}</b><span>{r.aging}</span></div>}
        </div>
        {r.servingNote && <p style={{ marginTop: 10 }}>{r.servingNote}</p>}
      </div>
    ),
    // 잔·도구 — 술 정보에서 규칙으로 고르므로 분석 비용이 들지 않는다
    glass: <GlasswareCard result={r} />,
    gear: <GearCard result={r} />,
    // 섞어 마시기 — 위스키만. 제조법을 규칙으로 고르므로(lib/mixes.js) 분석 비용이 없다
    mix: <MixGuide result={r} />,
    prep: <ServingTimer result={r} />,
    // 유사주 — 카탈로그에 있는 술만 눌러서 볼 수 있다 (새 분석 비용 없음)
    similar: (
      <SimilarCard names={r.similar} category={r.category} currentName={r.name} onExplore={onExplore} />
    ),
    trivia: r.trivia && (
      <div className="card"><div className="card-title">{t("알고 마시면 더 맛있는 이야기")}</div><p>{r.trivia}</p></div>
    ),
    tips: Array.isArray(r.tips) && r.tips.length > 0 && (
      <div className="card">
        <div className="card-title">{t("음용 팁")}</div>
        <ul className="tips-list">{r.tips.map((tip, i) => <li key={i}>{tip}</li>)}</ul>
      </div>
    ),
    // 웹 검색은 기본 OFF(원가 7.5배) — 필요할 때만 사용자가 켠다
    deep: onDeepSearch && !meta?.usedWeb && (
      <div className="card">
        <div className="card-title">{t("정보가 부족한가요?")}</div>
        <p style={{ color: "var(--ink-dim)", fontSize: 13, marginBottom: 14 }}>
          {t("웹에서 최신 시세·평점·수상 이력을 추가로 찾아 다시 분석합니다. 약 3분 걸립니다.")}
        </p>
        <button className="btn" style={{ width: "100%" }} onClick={() => onDeepSearch(r.name)}>
          {t("최신 정보 더 찾기")}
        </button>
      </div>
    ),
  };

  // 앱이 정한 순서가 곧 목록이다 — 적지 않은 조각은 그 앱에서 뜻이 없어 빼는 것이다.
  // (사케에 "빈티지별 가격"은 넣지 않는다. 해마다 값이 갈리는 술이 아니다)
  // 앱이 순서를 정하지 않았으면 전부 기본 순서로 보여 준다.
  const layout = resultLayout(r.category);
  const order = layout?.length ? layout : Object.keys(sections);

  return (
    <div className="result">
      {/* 히어로 */}
      <div className="hero">
        <div
          className="hero-glow"
          style={{ background: `radial-gradient(360px 240px at 50% 0%, ${glow}, transparent 70%)` }}
        />
        {/* 주종 엠블럼을 배경 워터마크로 */}
        <HeroVisual result={r} thumb={thumb} shop={shop} />
        <span className="hero-cat">
          <CatIcon category={r.category} size={22} />
          {t(cat.label)}
          {r.type ? ` · ${r.type}` : ""}
        </span>
        <h1 className="hero-name">{r.name}</h1>
        <div className="hero-rule"><i>✦</i></div>
        <div className="hero-meta">
          <Flag country={r.country} width={17} />
          {[r.producer, r.vintage, r.region, r.country, r.alcohol].filter(Boolean).join(" · ")}
        </div>
        {partial && (
          <div className="partial-note">
            {/* 판매처 상품 정보로 넣은 술(basis 가 있다)은 도수 · 정미율까지 있어 "이름만"이 아니다 */}
            {r.basis && /さけのわ/.test(r.basis)
              ? t("일본 사케 공개 데이터(さけのわ)의 브랜드 정보와 현지 맛 평가만 있는 술이에요. 국내 판매·가격 정보와 이야기는 아직 없어요.")
              : r.basis
              ? t(ESTIMATE_ONLY ? "기본 정보까지만 있는 술이에요. 이야기·페어링은 아직 없어요 — 라벨을 찍으면 분석해서 채워 드려요." : "판매처(데일리샷) 상품 정보까지만 있는 술이에요. 이야기·페어링은 아직 없어요 — 라벨을 찍으면 분석해서 채워 드려요.")
              : t("이 술은 이름·주종과 예상 가격대만 있는 상태입니다. 라벨을 찍으면 스토리와 페어링까지 채워집니다.")}
          </div>
        )}
        <div className="badges">
          <span className={`badge ${r.knowledge === "rich" ? "gold" : ""}`}>
            {r.knowledge === "rich" ? t("확실한 정보") : r.knowledge === "moderate" ? t("부분 확인") : t("일반 추정")}
          </span>
          {meta?.demo && <span className="badge">{t("데모 모드")}</span>}
          {meta?.cached && <span className="badge">{t("저장된 정보")}</span>}
          {meta?.usedWeb && <span className="badge gold">{t("웹 검색 보강")}</span>}
          {meta?.webFellBack && <span className="badge">{t("지식 기반 분석")}</span>}
        </div>
      </div>

      {/* 조각들을 앱이 정한 순서대로 — 순서는 lib/apps/<키>.js 의 layout.result */}
      {order.map((key) => (
        <Fragment key={key}>{sections[key] || null}</Fragment>
      ))}

      <div className="result-actions">
        {/* 공유 카드에는 판매처 이미지를 쓰지 않는다.
            우리가 만들어 배포하는 결과물이라, 남의 상품 사진과 그 위에 합성된
            타사 로고가 출처 없이 퍼지게 된다. 내가 찍은 사진이나 주종 엠블럼만 쓴다. */}
        <ShareCard result={r} thumb={thumb} onToast={onToast} />
        <button className="btn primary" onClick={onRescan}>{t("다른 술 스캔")}</button>
      </div>

      <ScrollTop />
    </div>
  );
}
