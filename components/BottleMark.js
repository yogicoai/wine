// 보틀렌즈 마크 — 렌즈 안에 사케 · 위스키 · 와인 세 가지 술이 층으로 담겨 있다(힉스필드 2026-12-21).
// 와인 · 사케 앱 마크(public/icons/mark-*-light.png)와 같은 테 · 같은 빛. 테 밖은 투명해 어느 바탕에 올려도 된다.
// 그림은 scripts/bottle-images.mjs 가 docs/design/bottle-2026-12-21/mark-bottle.png 에서 만든다.
export function BottleMark({ size = 28, className = "" }) {
  return (
    <img
      className={`bottle-mark ${className}`}
      src={size > 56 ? "/icons/mark-bottle.webp" : "/icons/mark-bottle-s.webp"}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
    />
  );
}
