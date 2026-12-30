"use client";

// 회원가입 — 카카오 · Google 로그인을 마친 사람이 약관 동의 → 만 19세 본인인증 → 프로필을 한 화면에서 넘긴다.
//
// 지금 몇 단계인지는 서버가 안다(app/api/auth/signup). 휴대폰은 본인인증 때 화면째 넘어갔다가 이 주소로 되돌아오므로
// (/signup?identityVerificationId=…), 열릴 때마다 서버에 물어 그 자리에서 잇는다.
// 다음 단추는 엄지가 닿는 아래에 붙인다.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "./Icon";
import { AGREEMENTS, AVATARS, NICK, STRENGTHS, agreeTerms, checkIdentity, signUp, signupState } from "@/whisky/lib/member";
import { loadIdentity, openIdentity } from "@/whisky/lib/identity";
import { MOODS } from "@/whisky/lib/look";

const STEPS = [
  { key: "terms", label: "약관 동의" },
  { key: "identity", label: "19세 인증" },
  { key: "profile", label: "프로필" },
];
// 동의 항목의 "보기" — 약관 화면(어드민 '사업자 정보·약관'에서 게시한 판)
const VIEW = { terms: "/terms", privacy: "/privacy" };

export default function SignupFlow() {
  const router = useRouter();
  const [info, setInfo] = useState(null); // 서버가 알려 준 지금 단계 · 이메일 · 인증 창에 넣을 값
  const [step, setStep] = useState(null); // null 읽는 중 · "terms" · "identity" · "profile" · "underage"
  const [checked, setChecked] = useState({});
  const [ready, setReady] = useState(false); // 인증 창을 띄울 준비
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState("highball");
  const [moods, setMoods] = useState([]);
  const [strength, setStrength] = useState(3);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const returned = useRef(null); // 휴대폰에서 인증을 마치고 돌아온 주소의 값

  const requiredOk = AGREEMENTS.filter((a) => a.required).every((a) => checked[a.key]);
  const allOn = AGREEMENTS.every((a) => checked[a.key]);
  const nick = nickname.trim();
  const nickOk = nick.length >= NICK.min && nick.length <= NICK.max;

  function show(s) {
    setInfo(s);
    setChecked(s.agreements);
    setStep(s.step);
  }

  // 무엇을 하다 막혔는지에 따라 — 시간이 지났으면 로그인부터, 나이가 안 되면 안내, 나머지는 이 자리에 적는다
  function failed(e) {
    if (e.status === 404) return router.replace("/login?m=expired");
    if (e.first) return router.replace("/login?m=error"); // 지금 단계조차 읽지 못했다
    if (e.underage) return setStep("underage");
    setError(e.message);
  }

  async function run(job) {
    setBusy(true);
    setError("");
    try {
      await job();
    } catch (e) {
      failed(e);
    }
    setBusy(false);
  }

  const confirm = async () => {
    const r = await checkIdentity();
    if (r.member) return router.replace(r.next || "/me"); // 이미 회원 — 그 계정으로 로그인됐다
    show(r);
  };

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.has("identityVerificationId")) {
      returned.current = { failed: sp.has("code"), message: sp.get("message") };
      window.history.replaceState(null, "", "/signup"); // 새로 고쳐도 같은 결과를 두 번 묻지 않게
    }
    let alive = true;
    run(async () => {
      const s = await signupState().catch((e) => {
        throw Object.assign(e, { first: true });
      });
      if (!alive) return;
      show(s);
      const back = returned.current;
      if (!back || s.step !== "identity") return;
      returned.current = null;
      if (back.failed) throw new Error(back.message || "인증을 마치지 못했어요. 다시 눌러 주세요");
      await confirm();
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 인증 창 준비는 그 단계에 오자마자 — 단추를 누른 뒤에 불러오면 브라우저가 창을 막는다
  const prepare = () =>
    loadIdentity().then(
      () => {
        setReady(true);
        setError("");
      },
      (e) => setError(e.message)
    );
  useEffect(() => {
    if (step === "identity" && !ready) prepare();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const toggleAll = () => setChecked(allOn ? {} : Object.fromEntries(AGREEMENTS.map((a) => [a.key, true])));
  const toggle = (key) => setChecked((c) => ({ ...c, [key]: !c[key] }));
  const toggleMood = (m) => setMoods((list) => (list.includes(m) ? list.filter((x) => x !== m) : [...list, m]));

  function back() {
    setError("");
    if (step === "identity") setStep("terms");
    else router.push("/login");
  }

  function verify() {
    if (!ready) return void prepare();
    run(async () => {
      if (await openIdentity(info.request)) await confirm();
    });
  }

  const finish = () =>
    run(async () => {
      const r = await signUp({ nickname: nick, avatar, taste: { moods, strength } });
      const to = r.next || "/me";
      router.replace(`${to}${to.includes("?") ? "&" : "?"}welcome=1`); // 환영 인사는 도착한 화면이 띄운다
    });

  if (step === null) return <main className="page page-detail page-narrow"><div className="skeleton" /></main>;
  if (step === "underage")
    return (
      <main className="page page-detail page-narrow">
        <div className="panel board-empty">
          <strong>만 19세 미만은 가입할 수 없어요</strong>
          <p className="note">술을 다루는 앱이라 법에 따라 성인만 가입을 받아요. 방금 확인한 정보는 남기지 않았어요.</p>
          <Link href="/" className="btn-primary">처음으로</Link>
        </div>
      </main>
    );

  // 본인인증을 하지 않을 때는 단계 줄에서 "19세 인증"을 뺀다(서버가 info.identity 로 알려 준다)
  const steps = info?.identity === false ? STEPS.filter((s) => s.key !== "identity") : STEPS;
  const at = steps.findIndex((s) => s.key === step);
  const next = {
    terms: { label: busy ? "잠시만요…" : "동의하고 계속하기", ok: requiredOk && !busy, go: () => run(async () => show(await agreeTerms(checked))) },
    identity: { label: busy ? "확인하는 중…" : ready || error ? "본인인증 하기" : "준비하는 중…", ok: !busy && (ready || !!error), go: verify },
    profile: { label: busy ? "가입하는 중…" : "시작하기", ok: nickOk && !busy, go: finish },
  }[step];

  return (
    <main className="page page-detail page-narrow">
      <button className="back" onClick={back} aria-label="뒤로">
        <Icon name="back" size={22} />
      </button>

      <div className="flow-top">
        <span className="flow-dots" aria-hidden="true">
          {steps.map((s, i) => <i key={s.key} className={i <= at ? "on" : ""} />)}
        </span>
        <span className="flow-step">
          {at + 1}/{steps.length} · {steps[at].label}
        </span>
      </div>

      {step === "terms" && (
        <>
          <h1 className="display">약관에 동의해 주세요</h1>
          <p className="lead">{info.provider === "google" ? "Google" : "카카오"} 계정으로 가입해요.</p>
          <button className={`agree-all ${allOn ? "is-on" : ""}`} onClick={toggleAll} aria-pressed={allOn}>
            <span className="check"><Icon name="check" size={16} /></span>
            모두 동의해요
          </button>
          <ul className="agree-list">
            {AGREEMENTS.map((a) => (
              <li key={a.key}>
                <button className={`agree ${checked[a.key] ? "is-on" : ""}`} onClick={() => toggle(a.key)} aria-pressed={!!checked[a.key]}>
                  <span className="check"><Icon name="check" size={14} /></span>
                  <span>
                    <em className={a.required ? "" : "opt"}>{a.required ? "[필수]" : "[선택]"}</em>
                    {a.label}
                  </span>
                </button>
                {VIEW[a.key] && (
                  <a className="agree-view" href={VIEW[a.key]} target="_blank" rel="noreferrer">
                    보기
                  </a>
                )}
              </li>
            ))}
          </ul>
          <dl className="consent">
            <div><dt>받는 것</dt><dd>{info.provider === "google" ? "Google 계정 번호" : "카카오 회원번호"}{info.identity ? ", 태어난 해, 같은 사람인지 확인하는 값, 닉네임과 취향" : ", 닉네임과 취향"}</dd></div>
            <div><dt>쓰는 곳</dt><dd>{info.identity ? "로그인과 회원 확인, 만 19세 확인, 여러 번 가입 막기, 취향에 맞는 추천" : "로그인과 회원 확인, 취향에 맞는 추천"}</dd></div>
            <div><dt>보관</dt><dd>탈퇴할 때까지. 탈퇴하면 바로 지워요</dd></div>
          </dl>
          <p className="note dim">동의하지 않아도 되지만, 그러면 가입할 수 없어요. 자세한 내용은 "보기"를 눌러 주세요.</p>
        </>
      )}

      {step === "identity" && (
        <>
          <h1 className="display">만 19세 이상인지 확인할게요</h1>
          <p className="lead">술을 다루는 앱이라 법에 따라 성인만 가입할 수 있어요. 처음 한 번만 하면 돼요.</p>
          <div className="verify-card">
            <strong>인증은 이렇게 해요</strong>
            <ul className="verify-list">
              <li>아래 단추를 누르면 KG이니시스 통합인증 창이 열려요.</li>
              <li>PASS · 토스 · 네이버 · 카카오 가운데 쓰는 것을 골라 인증해요.</li>
              <li>비용은 들지 않아요.</li>
            </ul>
            <p className="note dim">우리가 남기는 것은 태어난 해와, 같은 사람이 두 번 가입하는 것을 막는 확인값뿐이에요. 이름과 전화번호는 남기지 않아요.</p>
          </div>
        </>
      )}

      {step === "profile" && (
        <>
          <h1 className="display">어떻게 불러 드릴까요?</h1>
          <p className="lead">만 19세 이상인 것을 확인했어요.</p>
          <div className="profile-preview">
            <span className="avatar l" style={{ "--av": AVATARS[avatar] }}>{nick.slice(0, 1) || "?"}</span>
          </div>
          <div className="panel">
            <label className="field">
              <span>닉네임</span>
              <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={NICK.max} placeholder="예: 민수" enterKeyHint="done" />
            </label>
            <p className="note dim">{NICK.min}~{NICK.max}자. 레시피를 보낼 때 이 이름이 붙어요.</p>

            <span className="chips-cap">프로필 색</span>
            <div className="avatar-picks">
              {Object.entries(AVATARS).map(([k, color]) => (
                <button key={k} className={`avatar-pick ${avatar === k ? "is-on" : ""}`} style={{ "--av": color }} onClick={() => setAvatar(k)} aria-label={`프로필 색 ${k}`} aria-pressed={avatar === k} />
              ))}
            </div>

            <span className="chips-cap">좋아하는 맛 (여럿 골라도 돼요)</span>
            <div className="chips">
              {MOODS.map((m) => (
                <button key={m} className={`chip ${moods.includes(m) ? "is-on" : ""}`} onClick={() => toggleMood(m)} aria-pressed={moods.includes(m)}>
                  {m}
                </button>
              ))}
            </div>

            <div className="seg-group">
              <span className="seg-label">좋아하는 농도</span>
              <div className="seg" role="radiogroup" aria-label="좋아하는 농도">
                {STRENGTHS.map((o) => (
                  <button key={o.ratio} role="radio" aria-checked={o.ratio === strength} className={o.ratio === strength ? "is-on" : ""} onClick={() => setStrength(o.ratio)}>
                    <b>{o.label}</b>
                    <small>1 : {o.ratio}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {error && <p className="note warn" role="alert">{error}</p>}

      <div className="flow-next">
        <button className="btn-primary" disabled={!next.ok} onClick={next.go}>
          {next.label}
        </button>
      </div>
    </main>
  );
}
