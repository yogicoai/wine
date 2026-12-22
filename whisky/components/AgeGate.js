"use client";

// 처음 들어온 사람에게 묻는 "만 19세 이상인가요?" — 규칙(쿠키 · 묻지 않는 화면)은 whisky/lib/ageGate.js.
// 와인 · 사케 · 위스키 두 레이아웃에 하나씩 둔다. 서버는 늘 그려 두고(미리 만들어 둔 화면도 그대로 쓰게),
// 이미 답한 사람 · 회원은 head 의 script 가 첫 그림 전에 가리고 여기서도 곧 걷는다.

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { BottleMark } from "@/components/BottleMark";
import { AGE_FREE, ageAnswered, rememberAdult } from "@/whisky/lib/ageGate";
import "./AgeGate.css";

export default function AgeGate() {
  const path = usePathname() || "/";
  const [state, setState] = useState("ask"); // ask · no · done
  const [year, setYear] = useState(null);
  const card = useRef(null);
  const open = state !== "done" && !AGE_FREE.test(path);

  // 답했거나 회원이면 걷는다. 태어난 해 안내는 브라우저 시계로 — 미리 만들어 둔 화면이 해를 넘겨도 맞게
  useEffect(() => {
    if (ageAnswered()) setState("done");
    setYear(new Date(Date.now() + 9 * 3600e3).getUTCFullYear());
  }, []);

  // 열려 있는 동안 뒤 화면이 스크롤되지 않게 · 키보드 포커스는 물음 안에서만 돈다
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    (card.current?.querySelector("button") || card.current)?.focus();
    const onKey = (e) => {
      if (e.key !== "Tab" || !card.current) return;
      e.preventDefault();
      const items = [...card.current.querySelectorAll("button")];
      if (!items.length) return;
      const i = items.indexOf(document.activeElement);
      items[e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, state]);

  if (!open) return null;

  const yes = () => {
    rememberAdult();
    setState("done");
  };

  return (
    <div className="age-gate" role="dialog" aria-modal="true" aria-labelledby="age-title" aria-describedby="age-text">
      <div className="age-card" ref={card} tabIndex={-1}>
        {state === "ask" ? (
          <>
            <BottleMark size={64} className="age-mark" />
            <h2 id="age-title">만 19세 이상인가요?</h2>
            <p id="age-text">보틀렌즈는 술 정보를 다루는 서비스라 만 19세 이상만 이용할 수 있어요.</p>
            <p className="age-hint">{year ? `${year - 19}년이나 그 전에 태어났으면 '예'를 눌러 주세요.` : "\u00a0"}</p>
            <div className="age-actions">
              <button type="button" className="age-yes" onClick={yes}>
                예, 만 19세 이상이에요
              </button>
              <button type="button" className="age-no" onClick={() => setState("no")}>
                아니요
              </button>
            </div>
            <p className="age-note">한 번 답하면 이 기기에서는 다시 묻지 않아요.</p>
          </>
        ) : (
          <>
            <i className="age-19" aria-hidden="true">
              19
            </i>
            <h2 id="age-title">만 19세 미만은 이용할 수 없어요</h2>
            <p id="age-text">보틀렌즈는 술 정보를 다루는 서비스라 만 19세 이상만 이용할 수 있어요. 만 19세가 되면 다시 찾아 주세요.</p>
          </>
        )}
      </div>
    </div>
  );
}
