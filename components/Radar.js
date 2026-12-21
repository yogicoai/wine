"use client";

import { THEME, UI } from "@/lib/appProfile";
import { t } from "@/lib/i18n";

// 4~6축 레이더 차트 — 술의 플레이버 시그니처 / 사용자 취향 프로필 공용
// 색은 앱 프로필의 accent 를 따른다. 밝은 디자인은 지금 보는 술의 색(CSS 변수)을 쓴다 —
// 보틀렌즈는 술마다 색이 달라, 앱 색 하나로 그리면 그래프만 회색으로 남는다. 속성은 변수를 못 읽어 style 로 건다
const mix = (n) => `color-mix(in oklab, var(--gold) ${n}%, transparent)`;
export default function Radar({ profile, size = 240, accent = THEME.accent }) {
  if (!Array.isArray(profile) || profile.length < 3) return null;

  const col = UI === "light" ? { line: mix(20), fill: mix(24), edge: "var(--gold)" } : { line: THEME.accentLine, fill: THEME.accentFill, edge: accent };
  const c = size / 2;
  const rMax = size * 0.325;
  const n = profile.length;
  const angle = (i) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i, r) => [c + Math.cos(angle(i)) * r, c + Math.sin(angle(i)) * r];

  const rings = [0.33, 0.66, 1].map((f) =>
    profile.map((_, i) => pt(i, rMax * f).join(",")).join(" ")
  );
  const shape = profile
    .map((p, i) => pt(i, (Math.max(0, Math.min(100, p.value || 0)) / 100) * rMax).join(","))
    .join(" ");

  return (
    <div className="radar-wrap">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {rings.map((r, i) => (
          <polygon key={i} points={r} style={{ fill: "none", stroke: col.line }} />
        ))}
        {profile.map((_, i) => {
          const [x, y] = pt(i, rMax);
          return <line key={i} x1={c} y1={c} x2={x} y2={y} style={{ stroke: col.line }} />;
        })}
        <polygon points={shape} style={{ fill: col.fill, stroke: col.edge }} strokeWidth="1.5" />
        {profile.map((p, i) => {
          const [x, y] = pt(i, rMax + 18);
          return (
            <text key={i} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="radar-label">
              {t(p.axis)}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
