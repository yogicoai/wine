"use client";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import WineCard, { liquidOf, bandText } from "./WineCard";
import { kindBottle } from "@/lib/appProfile";
import { t } from "@/lib/i18n";

// 보틀렌즈 홈 "전체" — 세 술의 오늘의 한 병과 인기 술. 술을 고르면 그 술의 홈으로 간다.
const CATS = [
  { key: "wine", noun: "와인", color: "#f1e2e5" },
  { key: "sake", noun: "사케", color: "#e3ecf4" },
  { key: "whisky", noun: "위스키", color: "#f6e8d2" },
];

export default function BottleHome({ onOpen, onPick, onSearch, onCapture }) {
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
      <h1 className="home-title">
        {t("오늘은 어떤 술을")}
        <br />
        {t("마셔 볼까요?")}
      </h1>
      <p className="lead">
        {data ? t("와인 · 사케 · 위스키 {n}종의 정보를 모았어요.", { n: data.total.toLocaleString() }) : t("와인 · 사케 · 위스키 정보를 모았어요.")}
      </p>

      <div className="bh-acts">
        <button className="btn primary" onClick={onCapture}><Icon name="camera" size={20} />{t("라벨 찍기")}</button>
        <button className="btn" onClick={onSearch}><Icon name="search" size={20} />{t("이름으로 찾기")}</button>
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
