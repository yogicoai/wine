// 앱 이름 "보틀렌즈" 로고 — 와인 · 사케 화면과 같은 마크(components/BottleMark.js) + 글자.
import { BottleMark } from "../../components/BottleMark.js";

export { BottleMark as BrandMark };

/** 마크 + 글자. size 는 마크 크기 — 글자는 CSS(.brand-word)가 정한다 */
export default function Brand({ size = 28, className = "" }) {
  return (
    <span className={`brand ${className}`}>
      <BottleMark size={size} className="brand-mark" />
      <span className="brand-word">
        Bottle <b>Lens</b>
      </span>
    </span>
  );
}
