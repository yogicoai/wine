// 보틀렌즈 — 와인 · 사케 · 위스키를 하나로 합친 앱(2026-12-21 클라이언트 요청).
//
// 와인 · 사케는 lib/apps/wine.js · sake.js 의 색 · 종류 · 말 · 화면 순서를 그대로 꺼내 쓰고(lib/appProfile.js lightOf · resultLayout),
// 위스키는 따로 만들던 화면(app/(whisky) · whisky/)을 그대로 쓴다. 여기에는 세 술이 함께 나오는 자리의 것만 둔다.
import wine from "./wine.js";

const bottle = {
  key: "bottle",
  name: "보틀렌즈",
  nameEn: "Bottle Lens",
  tagline: "와인 · 사케 · 위스키 라벨을 읽는 AI 안내",
  motto: "AI guide for every bottle",
  locale: "ko",
  categories: ["wine", "sake", "whisky"],
  scope: ["wine", "sake", "whisky"],
  // 와인 앱과 같은 열쇠 — 같은 주소에서 이어 쓰면 글자 크기 · 타이머가 남는다
  storageKey: "bottlelens",
  // DB 이름 — 운영 와인 · 사케의 winelens 와 나눴다(2026-12-21). 환경변수에 잘못 적어 빈 DB 를 보는 일이 있어 여기에 적는다(lib/mongodb.js)
  db: "bottle",
  harvestCategories: ["wine", "sake", "whisky"],

  // 가격은 우리가 매긴 추정 가격대뿐. 판매처(데일리샷) 별점 · 후기 · 가격 · 이름은 내보내지 않고, 판매처에 묻지도 않는다
  priceMode: "band",
  estimateOnly: true,

  theme: {
    ...wine.theme,
    light: {
      ...wine.theme.light,
      // 세 술이 함께 나오는 자리는 어느 한 술의 색이 아니라 먹색 — 술을 고르면 그 술의 색이 된다
      accent: "#4a423b",
      accentText: "#3a332d",
      accentDeep: "#26211d",
      accentSoft: "#f1ede8",
      button: "linear-gradient(180deg, #4d453e 0%, #2b2521 100%)",
      home: { noun: "술", title: ["오늘은 어떤 술을", "마셔 볼까요?"] },
      kinds: [],
      bottles: [],
    },
  },

  // 술을 고르지 않은 자리("전체")의 말
  copy: {
    "우리가 아는 와인": "우리가 아는 술",
    "와인 둘러보기부터": "술 둘러보기부터",
  },

  // 술을 골랐을 때에도 늘 쓰는 말 — 메뉴판은 시중가와 견주지 않으므로(추정 가격대뿐) "가성비 순"이라고 하지 않는다
  copyAll: {
    // 셀러 · 기록은 서버에 있고 아직 사람마다 나뉘지 않는다 — 로그인이 붙기 전까지 "이 기기에만"이라고 하지 않는다
    "지금 기록은 이 기기에만 저장됩니다": "로그인은 아직 준비 중입니다",
    "로그인을 붙이면 위 항목이 기기가 아니라 계정에 묶입니다. 지금 쌓는 기록은 그때 계정으로 옮길 수 있도록 남겨 둡니다.":
      "로그인이 열리면 셀러와 기록을 내 계정에 모아 볼 수 있습니다.",
    "술병 앞면 라벨 한 장. 이름을 읽어 정보·가격·페어링을 찾아드립니다.":
      "술병 앞면 라벨 한 장. 이름을 읽어 정보·추정 가격대·페어링을 찾아드립니다.",
    "식당 메뉴판이나 와인 리스트를 한 장. 적힌 술을 모두 뽑아 가성비 순으로 정리합니다. 병을 여러 개 찍는 것이 아니라 글자가 적힌 목록을 찍는 기능입니다.":
      "식당 메뉴판을 한 장. 적힌 술을 모두 읽어 어떤 술인지 정리합니다. 병을 여러 개 찍는 것이 아니라 글자가 적힌 목록을 찍는 기능입니다.",
    "와인 리스트": "메뉴판",
    "{cat} 리스트": "메뉴판",
    "식당 와인 리스트를 찍으면": "식당 메뉴판을 찍으면",
    "가성비 순으로 정리해 드립니다.": "적힌 술을 모두 읽어 드립니다.",
  },
  layout: {},
};

export default bottle;
