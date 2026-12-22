import "./fonts/pretendard/pretendard.css";
import "./globals.css";
import TabBar from "@/whisky/components/TabBar";
import TopBar from "@/whisky/components/TopBar";
import AccountDrawer from "@/whisky/components/AccountDrawer";
import AgeGate from "@/whisky/components/AgeGate";
import { AGE_GATE_SCRIPT } from "@/whisky/lib/ageGate";
import { SITE_URL } from "@/lib/site";

export const metadata = {
  robots: { index: false, follow: false }, // 시연 단계 — 와인 · 사케 쪽과 같게
  icons: { icon: "/icons/app-bottle-192.png", apple: "/icons/app-bottle-180.png" },
  metadataBase: new URL(SITE_URL),
  // 공유 그림 — 와인 · 사케 화면과 같은 것. 레시피처럼 제 그림이 있는 화면은 그 화면이 바꿔 쓴다
  openGraph: { type: "website", locale: "ko_KR", siteName: "보틀렌즈", images: [{ url: "/img/bottle/og.jpg", width: 1200, height: 630, alt: "보틀렌즈" }] },
  twitter: { card: "summary_large_image" },
  title: "보틀렌즈 — 위스키",
  description: "가진 위스키와 재료로 오늘 한 잔. 하이볼·잭콕·진저 하이볼 비율과 만드는 순서를 한눈에.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <head>
        {/* 위스키 병 사진은 회사 Cafe24 서버에 있다 — 첫 화면에 병이 보이는 곳(위스키 상세 등)에서 연결을 미리 열어 둔다 */}
        <link rel="preconnect" href="https://yogibo.openhost.cafe24.com" />
        {/* 만 19세 물음을 이미 답한 사람 · 회원에게는 첫 그림부터 가린다(whisky/lib/ageGate.js). 첫 그림 전에 돌아야 해서 head 의 날 script */}
        <script dangerouslySetInnerHTML={{ __html: AGE_GATE_SCRIPT }} />
      </head>
      <body>
        <div className="app">
          <TopBar />
          {children}
        </div>
        <TabBar />
        {/* 내 정보 서랍 — 위쪽 이름 줄 · PC 위쪽 메뉴의 프로필 단추가 연다 */}
        <AccountDrawer />
        {/* 처음 들어온 사람에게 "만 19세 이상인가요?" — 약관 세 문서 · 관리 화면은 묻지 않는다 */}
        <AgeGate />
      </body>
    </html>
  );
}
