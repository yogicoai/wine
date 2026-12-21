"use client";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import WineCard, { liquidOf, bandText } from "./WineCard";
import { kindBottle } from "@/lib/appProfile";
import { isCold } from "@/lib/season";
import { t } from "@/lib/i18n";

// 보틀렌즈 홈 "전체" — 세 술의 오늘의 한 병과 인기 술. 술을 고르면 그 술의 홈으로 간다.
const CATS = [
  { key: "wine", noun: "와인", color: "#f1e2e5" },
  { key: "sake", noun: "사케", color: "#e3ecf4" },
  { key: "whisky", noun: "위스키", color: "#f6e8d2" },
];

// 겨울 판 — 데워 마시는 세 가지. 온도 · 방법은 사케 홈 배너(40~45℃ 준마이) · 핫 토디 레시피(whisky/lib/cocktails.js)와 같은 말을 쓴다
const WARM = [
  { name: "뱅쇼", how: "레드 와인에 오렌지 · 계피를 넣고 끓지 않게 데워요.", go: "레드 와인", cat: "wine", kind: "레드" },
  { name: "데운 사케", how: "준마이를 40~45℃로 데우면 감칠맛이 살아나요.", go: "준마이", cat: "sake", kind: "준마이" },
  { name: "핫 토디", how: "위스키에 꿀 · 뜨거운 물 · 레몬을 더해요.", go: "레시피", href: "/recipes/hottoddy" },
];

export default function BottleHome({ onOpen, onPick, onBrowse, onSearch, onCapture }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/browse?home=1")
      .then((r) => r.json())
      .then((d) => alive && (d.cats ? setData(d) : setFailed(true)))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const open = (w) => (w.whiskyId ? window.location.assign(`/whisky/${w.whiskyId}`) : onOpen(w));

  return (
    <div className="page-home">
      <div className="bh-hero">
        <div className="bh-hero-copy">
          <h1 className="home-title">
            {t("오늘은 어떤 술을")}
            <br />
            {t("마셔 볼까요?")}
          </h1>
          <p className="lead">
            {data ? t("와인 · 사케 · 위스키 {n}종의 정보를 모았어요.", { n: data.total.toLocaleString() }) : t("와인 · 사케 · 위스키 정보를 모았어요.")}
          </p>
        </div>
        {/* 세 술 — 힉스필드 2026-12-21, 원본 docs/design/bottle-2026-12-21/trio.png */}
        <img
          className="bh-hero-art"
          src="/img/bottle/trio-960.webp"
          srcSet="/img/bottle/trio-480.webp 480w, /img/bottle/trio-960.webp 960w"
          sizes="(min-width: 720px) 380px, 160px"
          width={960}
          height={829}
          alt=""
          fetchPriority="high"
        />
        <div className="bh-acts">
          <button className="btn primary" onClick={onCapture}><Icon name="camera" size={20} />{t("라벨 찍기")}</button>
          <button className="btn" onClick={onSearch}><Icon name="search" size={20} />{t("이름으로 찾기")}</button>
        </div>
      </div>

      {failed && <p className="note dim">{t("술 목록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.")}</p>}

      <div className="bh-today">
        {CATS.map((c) => {
          const w = data?.cats[c.key].today;
          return (
            <div key={c.key} className="bh-card" style={{ "--cc": c.color }}>
              <button className="bh-head" onClick={() => onPick(c.key)}>
                <strong>{t(c.noun)}</strong>
                <span>{data ? t("{n}종", { n: data.cats[c.key].total.toLocaleString() }) : ""}</span>
                <Icon name="chevron" size={18} />
              </button>
              {!data && !failed && <div className="bh-pick bh-wait" aria-hidden="true"><i /><span><i /><i /></span></div>}
              {w && (
                <button className="bh-pick" onClick={() => open(w)}>
                  <img src={w.image || kindBottle(w)} alt="" />
                  <span>
                    <small>{t("오늘의 {noun}", { noun: t(c.noun) })}</small>
                    <b>{w.name}</b>
                    <em>{[w.country && t(w.country), bandText(w.priceBand)].filter(Boolean).join(" · ")}</em>
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {data && isCold() && (
        <section className="bh-warm">
          <picture>
            <source media="(min-width: 720px)" srcSet="/img/bottle/winter-warm.jpg" />
            <img src="/img/bottle/winter-warm-m.jpg" alt="" loading="lazy" decoding="async" />
          </picture>
          <div className="bh-warm-copy">
            <small>{t("겨울의 한 잔")}</small>
            <h2>{t("추운 날엔 따뜻하게")}</h2>
            <ul>
              {WARM.map((w) => (
                <li key={w.name}>
                  <button onClick={() => (w.href ? window.location.assign(w.href) : onBrowse(w.cat, { kind: w.kind }))}>
                    <span>
                      <b>{t(w.name)}</b>
                      {t(w.how)}
                    </span>
                    <em>{t(w.go)}</em>
                    <Icon name="chevron" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {data && CATS.map((c) => (
        <section className="section" key={c.key}>
          <div className="section-head">
            <h2 className="h2">{t("인기 {noun}", { noun: t(c.noun) })}</h2>
            <button className="link-more" onClick={() => onPick(c.key)}>{t("더 보기")}</button>
          </div>
          <div className="rail">
            {data.cats[c.key].popular.map((w) => <WineCard key={w.key} item={w} onOpen={open} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
