// 찍기는 보틀렌즈 한 곳으로 모았다 — 와인 · 사케 · 위스키를 같이 읽는다(app/api/analyze). 옛 주소는 그리로 보낸다.
import { redirect } from "next/navigation";

export default function Scan() {
  redirect("/?go=capture");
}
