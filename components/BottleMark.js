// 보틀렌즈 마크 — 검은 렌즈 안에 와인 · 사케 · 위스키 세 가지 술이 층으로 담겨 있다.
// 그라데이션 · clipPath 없이 단색 도형만 쓴다 — 한 화면에 여러 개가 있어도 색이 빠지지 않게(위스키 렌즈 마크와 같은 까닭).
export const MARK_SHAPES = `<circle cx="16" cy="16" r="13.5" fill="#fff"/><path d="M4.65 12.1Q10.3 10.4 16 12.1T27.35 12.1A12 12 0 1 1 4.65 12.1Z" fill="#8fb4d6"/><path d="M4.02 16.6Q10 18.3 16 16.6T27.98 16.6A12 12 0 0 1 4.02 16.6Z" fill="#c8862a"/><path d="M6.2 22.9Q11.1 21.2 16 22.9T25.8 22.9A12 12 0 0 1 6.2 22.9Z" fill="#9b2f45"/><circle cx="16" cy="16" r="13.5" fill="none" stroke="#1d1b18" stroke-width="3"/><path d="M3.77 10.29A13.5 13.5 0 0 1 9.25 4.31" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.1" stroke-linecap="round"/>`;

export function BottleMark({ size = 28, className = "" }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: MARK_SHAPES }}
    />
  );
}
