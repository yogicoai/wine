"use client";

// 어드민 '사업자 정보·약관' 의 "실제 가격리스트" 탭 (2026-12-30 사용자 "어드민단에 실제 가격리스트라고 해서").
//   기능마다 1회 비용(운영 실측이 있으면 실측, 없으면 어림) · 지금 쓰는 / 실제로 불린 AI 모델 ·
//   이번 달 사용과 실제 비용 · 무료 · 유료 정책(제안) · 한 달 어림 비용.
// 숫자 규칙은 lib/aiCost.js, 실측은 /api/admin/ai(ai_cost ← lib/aiMeter.js · ai_usage ← lib/aiLimit.js).

import { useEffect, useMemo, useState } from "react";
import { adminApi } from "./api";
import { AI_FREE_PER_MONTH, MODEL_PRICES, PAID_PLAN, PRICE, avgPhoto, monthlyCost, paidLeft, unitCosts, wonOf } from "@/lib/aiCost";

const krw = (n) => `${Math.round(n).toLocaleString()}원`;
const isOpus = (m) => /^claude-opus-/.test(m || "");
const KIND = { identify: "라벨 읽기", analyze: "새로 정리 (목록에 없는 술)", menu: "메뉴판 읽기" };
const WARN = "#d9480f";
const OPUS = MODEL_PRICES["claude-opus-5-5"];

/** ai_cost 행 → 단계마다 { n, won: 1회 평균(요금 모르는 모델이 섞이면 null), models: {이름: 횟수} } */
function summarize(rows) {
  const out = {};
  for (const r of rows) {
    const k = (out[r.kind] ||= { n: 0, total: 0, unknown: false, models: {} });
    k.n += r.n;
    k.models[r.model] = (k.models[r.model] || 0) + r.n;
    const w = wonOf(r, r.model);
    if (w == null) k.unknown = true;
    else k.total += w;
  }
  for (const k of Object.values(out)) k.won = k.unknown || !k.n ? null : k.total / k.n;
  return out;
}

const SCENARIOS = [
  { label: "시작", users: 100, perUser: 8 },
  { label: "보통", users: 1000, perUser: 8 },
  { label: "많음", users: 10000, perUser: 8 },
  { label: "최대 — 모두 20번씩", users: 10000, perUser: AI_FREE_PER_MONTH },
];

export default function AdminAiCost() {
  const [live, setLive] = useState(null);
  const [err, setErr] = useState("");
  const [users, setUsers] = useState(1000);
  const [perUser, setPerUser] = useState(8);
  const [hit, setHit] = useState(50);

  useEffect(() => {
    adminApi("GET", "/api/admin/ai")
      .then(setLive)
      .catch((e) => setErr(e.message));
  }, []);

  const meter = useMemo(() => live?.meter || [], [live]);
  const month = live?.month;
  const all = useMemo(() => summarize(meter), [meter]);
  const now = useMemo(() => summarize(meter.filter((r) => r.month === month)), [meter, month]);
  const spend = useMemo(() => {
    let won = 0;
    let unknown = false;
    for (const r of meter) {
      if (r.month !== month) continue;
      const w = wonOf(r, r.model);
      if (w == null) unknown = true;
      else won += w;
    }
    return { won, unknown };
  }, [meter, month]);

  const u = unitCosts(all);
  const rate = hit / 100;
  const paid = paidLeft(u, rate);
  const src = (k) => (all[k]?.n ? (all[k].won == null ? `실측 ${all[k].n.toLocaleString()}번 · 모델 요금 확인 필요(어림으로 표시)` : `실측 ${all[k].n.toLocaleString()}번 평균`) : "어림 · 아직 실측 없음");

  const rows = [
    { what: "이름으로 찾기 · 목록에서 열기", cost: 0, how: "AI 를 부르지 않아요" },
    { what: "바코드 찍기", cost: 0, how: "목록에 연결된 바코드면 AI 를 부르지 않아요. 처음 보는 바코드는 라벨 사진으로 넘어가요" },
    { what: "라벨 사진 — 우리 목록에 있는 술", cost: u.hit, how: `라벨 읽기 1번 · ${src("identify")}` },
    { what: "라벨 사진 — 우리 목록에 없는 술", cost: u.miss, how: `라벨 읽기 + 새로 정리 · ${src("analyze")}` },
    { what: "메뉴판(와인 리스트) 사진", cost: u.menu, how: `메뉴 읽기 1번 · ${src("menu")}` },
    { what: "카카오 · Google 로그인, 카카오톡 공유", cost: 0, how: "카카오 · Google 이 요금을 받지 않아요" },
    { what: "만 19세 본인인증", text: "약 40원 + 부가세", how: "포트원 값을 넣을 때만, 가입할 때 1번 — 지금은 꺼져 있어요. 요금표로 다시 확인해야 해요" },
  ];

  const m = live?.models;
  const called = Object.entries(now).flatMap(([kind, k]) => Object.entries(k.models).map(([model, n]) => ({ kind, model, n })));
  const calledOpus = called.length > 0 && called.every((c) => isOpus(c.model));
  const configOpus = m && isOpus(m.identify.model) && isOpus(m.analyze.model);

  return (
    <>
      <section className="acard">
        <h2>실제 가격리스트</h2>
        <p className="note dim">기능을 한 번 쓸 때 우리가 내는 돈이에요. AI 를 부르는 것만 돈이 나가요 — 사진은 무슨 술인지 AI 가 먼저 읽어야 해서, 목록에 있는 술도 읽는 값은 나가요.</p>
        <div className="atable-wrap">
          <table className="atable">
            <thead>
              <tr>
                <th>하는 일</th>
                <th>1회 비용</th>
                <th>어떻게 셌나</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.what}>
                  <td>{r.what}</td>
                  <td>
                    <b>{r.text || (r.cost === 0 ? "0원" : `약 ${krw(r.cost)}`)}</b>
                  </td>
                  <td>{r.how}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note dim">
          실측: 운영에서 AI 를 부를 때마다 실제로 쓴 토큰을 모아 평균을 내요(2026-12-30 부터). 어림: 실측 전 계산이라 ±50% 다를 수 있어요. 요금은 {`Claude Opus 5.5 100만 토큰당 입력 $${OPUS.input} · 출력 $${OPUS.output}`}, 1달러 {PRICE.krwPerUsd.toLocaleString()}원({PRICE.asOf} 기준).
        </p>
      </section>

      <section className="acard">
        <h2>AI 모델 — Opus 로 분석하고 있나</h2>
        {err && <p className="note warn">{err}</p>}
        {!m ? (
          !err && <p className="note dim">불러오는 중…</p>
        ) : (
          <>
            <div className="adm-fields">
              {[
                ["라벨 · 메뉴판 읽기 (설정)", m.identify],
                ["새로 정리 (설정)", m.analyze],
              ].map(([label, x]) => (
                <div className="field" key={label}>
                  <span>{label}</span>
                  <b style={{ fontSize: 18, color: isOpus(x.model) ? undefined : WARN }}>{x.model || "(비어 있음)"}</b>
                  <small>
                    생각 깊이 {x.effort} · {x.set ? "Vercel 값" : "코드 기본값"}
                  </small>
                </div>
              ))}
            </div>
            <p style={{ margin: "12px 0 4px" }}>
              <b>이번 달 실제로 불린 모델</b>
            </p>
            {called.length ? (
              <ul className="note" style={{ margin: 0, paddingLeft: 18 }}>
                {called.map((c) => (
                  <li key={c.kind + c.model} style={{ color: isOpus(c.model) ? undefined : WARN }}>
                    {KIND[c.kind] || c.kind}: {c.model} · {c.n.toLocaleString()}번
                  </li>
                ))}
              </ul>
            ) : (
              <p className="note dim">아직 이번 달 AI 호출이 없어요. 라벨을 한 번 찍으면 여기에 실제 모델이 나와요.</p>
            )}
            <p className={`note ${(called.length ? calledOpus : configOpus) ? "dim" : "warn"}`}>
              {called.length
                ? calledOpus
                  ? "이번 달 실제 호출은 모두 Opus 예요."
                  : "Opus 가 아닌 호출이 있어요. Vercel 의 IDENTIFY_MODEL · CLAUDE_MODEL 을 claude-opus-5-5 로 바꾸거나 지우고 다시 배포하세요."
                : configOpus
                  ? "설정은 두 단계 모두 Opus 예요."
                  : "설정에 Opus 가 아닌 단계가 있어요. Vercel 의 IDENTIFY_MODEL · CLAUDE_MODEL 을 claude-opus-5-5 로 바꾸거나 지우고 다시 배포하세요."}
              {m.deepSearch && " 웹 검색이 켜져 있어 1회 비용이 위보다 훨씬 커요(DEEP_SEARCH=1)."}
            </p>
          </>
        )}
      </section>

      {live?.usage && (
        <section className="acard">
          <h2>이번 달 사용 ({live.usage.month})</h2>
          <div className="adm-fields">
            <div className="field">
              <span>실제 AI 비용</span>
              <b style={{ fontSize: 22 }}>약 {krw(spend.won)}</b>
              <small>{spend.unknown ? "요금을 모르는 모델이 섞여 그 몫은 빠졌어요" : "실제로 쓴 토큰으로 계산"}</small>
            </div>
            <div className="field">
              <span>찍은 사람(아이디 · 기기)</span>
              <b style={{ fontSize: 22 }}>{live.usage.people.toLocaleString()}명</b>
            </div>
            <div className="field">
              <span>무료 횟수로 센 분석</span>
              <b style={{ fontSize: 22 }}>{live.usage.calls.toLocaleString()}번</b>
            </div>
            <div className="field">
              <span>무료 {AI_FREE_PER_MONTH}번을 다 쓴 사람</span>
              <b style={{ fontSize: 22 }}>{live.usage.full.toLocaleString()}명</b>
            </div>
          </div>
        </section>
      )}

      <section className="acard">
        <h2>무료 · 유료 정책 (제안)</h2>
        <p>
          <b>무료: 아이디마다 한 달 {AI_FREE_PER_MONTH}번.</b> 로그인하지 않은 사람은 기기마다 {AI_FREE_PER_MONTH}번이에요. 다 쓰면 "다음 달 1일에 다시 쓸 수 있어요"가 나오고, 이름으로 찾는 것은 계속 돼요.
        </p>
        <p className="note dim">
          한 사람이 한 달에 쓰는 최대 비용: 약 {krw(AI_FREE_PER_MONTH * avgPhoto(u, rate))} (목록 비율 {hit}%) · 모두 목록에 없는 술이면 약 {krw(AI_FREE_PER_MONTH * u.miss)}
        </p>
        <p style={{ marginTop: 12 }}>
          <b>
            유료: 한 달 {PAID_PLAN.scans}번 {PAID_PLAN.krw.toLocaleString()}원
          </b>{" "}
          — 정확도 시험을 통과한 뒤에 열어요(아직 결제는 없어요).
        </p>
        <p className="note dim">
          1건에서 부가세 · 스토어 수수료 {Math.round(PAID_PLAN.storeFee * 100)}%를 빼면 약 {krw(paid.net)}. 지금 AI 로 {PAID_PLAN.scans}번을 다 쓰면 AI 비용 약 {krw(paid.ai)} →{" "}
          <b style={{ color: paid.left < 0 ? WARN : undefined }}>{paid.left < 0 ? `약 ${krw(-paid.left)} 손해` : `약 ${krw(paid.left)} 남음`}</b>. 회사 문서의 "남는 돈 약 {krw(PAID_PLAN.docLeft)}"은 저렴한 AI 로 바꾼다는 전제예요.
        </p>
      </section>

      <section className="acard">
        <h2>한 달 예상 비용</h2>
        <div className="adm-fields">
          <label className="field">
            <span>한 달 찍는 사람 수</span>
            <input type="number" min={0} value={users} onChange={(e) => setUsers(Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <label className="field">
            <span>한 사람이 한 달 찍는 횟수</span>
            <input type="number" min={0} max={AI_FREE_PER_MONTH} value={perUser} onChange={(e) => setPerUser(Math.min(AI_FREE_PER_MONTH, Math.max(0, Number(e.target.value) || 0)))} />
            <small>무료는 최대 {AI_FREE_PER_MONTH}번</small>
          </label>
          <label className="field">
            <span>우리 목록에 있는 술의 비율 (%)</span>
            <input type="number" min={0} max={100} value={hit} onChange={(e) => setHit(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} />
            <small>목록이 클수록 올라가요 — 실제 값은 운영하며 확인</small>
          </label>
        </div>
        <p style={{ fontSize: 20, margin: "12px 0 4px" }}>
          한 달 약 <b>{krw(monthlyCost(u, { users, perUser, hitRate: rate }))}</b>
        </p>

        <div className="atable-wrap" style={{ marginTop: 16 }}>
          <table className="atable">
            <thead>
              <tr>
                <th>경우</th>
                <th>한 달 찍는 사람</th>
                <th>1인 횟수</th>
                <th>한 달 비용</th>
              </tr>
            </thead>
            <tbody>
              {SCENARIOS.map((s) => (
                <tr key={s.label}>
                  <td>{s.label}</td>
                  <td>{s.users.toLocaleString()}명</td>
                  <td>{s.perUser}번</td>
                  <td>{krw(monthlyCost(u, { users: s.users, perUser: s.perUser, hitRate: rate }))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note dim">사진 1장 비용은 위 가격리스트 값(실측이 있으면 실측)으로, 목록 비율 {hit}% 로 계산했어요. 서버(Vercel Pro) · DB 요금은 따로예요.</p>
      </section>
    </>
  );
}
