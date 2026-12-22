# 보틀렌즈 — 위스키 화면 작업 안내

2026-12-21 에 따로 있던 위스키 저장소(`앱개발\whisky`, GitHub yogicoai/whi)를 이 저장소로 옮겼다.
와인 · 사케 화면(한 페이지 안에서 화면을 바꾸는 방식)과 만든 방식이 달라, 섞지 않고 나란히 두었다.
여기에는 코드만 봐서는 알 수 없는 결정만 적는다. 합치기 전의 긴 기록은 옛 저장소 CLAUDE.md 에 있다.

> 이 저장소는 GitHub 에 **공개**돼 있다. 직원 이름 · 연락처 · 비밀번호 · 접속 주소를 문서에 적지 않는다.

## 어디에 무엇이 있나

| 자리 | 내용 |
|---|---|
| `app/(whisky)/` | 위스키 화면 주소(`/whisky` 홈 · `/whiskies` 목록 · `/whisky/<id>` · `/recipes` · `/picks` · `/bar` · `/me` · `/board` · `/admin` …) |
| `whisky/components` · `whisky/lib` | 위스키 화면 부품과 규칙. 와인 · 사케의 `components` · `lib` 과 이름이 같은 파일이 있어 `@/whisky/...` 로 부른다 |
| `whisky/data` | 위스키 1,165종 · 배경 지운 병 사진 목록 · 황금레시피 |
| `app/api/{activity,admin,board,card,members,whisky-search}` | 위스키 화면이 쓰는 API |
| `app/api/auth` · `whisky/lib/server/{login,identity,signups,session,members}.js` | 로그인 · 가입 — 와인 · 사케 · 위스키가 함께 쓴다. 화면은 `/login` · `/signup` · `/account` 하나 |
| `lib/records.js` · `lib/owner.js` | 셀러 · 찍은 기록 · 취향 문답을 사람마다 나누는 규칙(회원 · 손님) |

- 레이아웃(글꼴 · CSS)이 와인 · 사케와 따로라, 두 쪽을 오갈 때는 페이지를 새로 연다.
- 라벨 찍기는 한 곳(`/?go=capture` → `/api/analyze`)으로 모았다. 위스키로 읽히면 `lib/whiskyLink.js` 가 `whisky/lib/match.js` 로 고른 뒤 `/whisky/<id>` 로 보낸다. 옛 `/scan` 은 그리로 넘긴다.
- DB 는 둘이다. 술 정보 · 셀러 · 기록은 `bottle`(이름은 `lib/apps/bottle.js` 의 `db` — MONGODB_DB 는 보지 않는다), 회원 · 로그인 · 게시판 · 배너 · 약관은 `whiskylens`(WHISKY_MONGODB_DB).
- `bottle` 은 2026-12-21 사용자 결정으로 운영 와인 · 사케의 `winelens` 와 나눈 것이다. 술 자료(`catalog` · `dailyshot`)만 복사했고 기록은 비워 시작했다(`scripts/db-copy.mjs --to-db`). `.env.local` 의 MONGODB_DB 는 와인 · 사케와 자료 스크립트가 쓰는 `winelens` 로 둔다. **자료를 고치는 스크립트는 두 DB 에 각각 돌린다**(`MONGODB_DB=bottle node --env-file=.env.local scripts/...`).

## 정해진 것

- **주(主)는 위스키 정보, 부(附)는 섞어 마시는 법.** 홈도 상세도 정보가 먼저고 레시피는 아래 코너에 둔다.
- 사용자는 술을 잘 모른다 — 피트 · 캐스크 스트렝스 같은 말은 풀어서 적는다.
- 가격은 추정 가격대("추정 2~5만원")로만 말한다. 판매처(데일리샷) 별점 · 후기 · 가격 · 링크는 두지 않는다(2026-12-21 클라이언트).
- 바탕 흰색, 판은 그림자 없는 옅은 따뜻한 회색(`--tile`), 강조는 호박색 하나. 흐린 유리는 떠 있는 층(아래 메뉴 · 단추 줄 · 공유 창)에만 쓴다.
- 제목 굵기는 700 까지 — 900 은 유치해 보인다고 했다.
- 어드민만 관리 화면 색(파랑 #3182f6)을 쓴다.
- 만 19세 이상만 가입한다. 나이는 태어난 해로 가른다(한국 시각의 올해 − 태어난 해 ≥ 19).
- 가입은 Google 로그인 → 약관 동의 → 만 19세 본인인증(포트원 · KG이니시스 통합인증) → 프로필. 구글 · 카카오 로그인만으로는 나이를 알 수 없어 본인인증이 꼭 있어야 한다. 카카오 로그인은 카카오 심사가 끝나면 더한다(2026-12-21 사용자 결정) — `login.js` 에 창구를 하나 더하고 `LoginPanel.js` 에 단추를 단다.
- 값 다섯(구글 둘 · 포트원 셋)과 게시한 이용약관 · 개인정보처리방침이 다 있어야 가입이 열린다(`login.js` signupOpen). 여는 법은 `docs/배포체크리스트.md` "회원 가입 열기".
- 가입 전 서랍(와인 · 사케 · 위스키)에는 구글 단추(`whisky/components/GoogleButton.js`)를 두고, 누르면 바로 구글로 간다(2026-12-22 사용자 요청). 카카오톡 같은 앱 안의 브라우저는 구글이 막아서 `/login`(바깥 브라우저 안내)으로 보낸다.
- 가입하지 않은 사람에게는 처음 들어올 때 "만 19세 이상인가요?"를 묻는다(2026-12-22 사용자 요청, `whisky/lib/ageGate.js` · `whisky/components/AgeGate.js`). "예"는 쿠키 `bl_adult` 로 1년 기억, 회원은 묻지 않는다. 약관 세 문서 · 관리 화면은 묻지 않는다. 바꾸면 청소년보호정책 1항 · 방침 11항(쿠키)도 같이 고친다.
- 본인인증 결과에서 남기는 것은 태어난 해와 중복 가입 확인값(CI 의 해시)뿐이다. 이름 · 전화 · 생년월일은 저장하지 않는다. 받는 것이 바뀌면 `whisky/lib/legal-drafts.js` 와 게시한 방침도 같이 고친다.
- 내 레시피 · 내 바는 아직 기기에만 둔다. 셀러 · 찍은 기록은 계정에 붙는다(로그인하면 그 기기의 손님 기록을 옮긴다).
- 약관 초안은 법률 검토를 거치지 않았다. 게시한 판은 지울 수 없으니 운영 DB 에 시험 게시하지 않는다.
- 만드는 과정 영상(약 52개 남음)은 사용자가 요청할 때 만든다.

## 합친 앱의 그림 · 계절 문구

- 로고 · 세 술 그림 · 겨울 사진은 힉스필드로 만들었다(2026-12-21, 3장 2.25크레딧). 원본은 `docs/design/bottle-2026-12-21`, 앱 크기로 줄이는 것은 `npm run bottle:images`, 카톡 공유 그림은 `node scripts/bottle-og.mjs`.
- 로고는 와인 · 사케 앱 로고와 같은 렌즈 테 안에 사케(파랑) · 위스키(호박) · 와인(자주)이 층으로 담긴 것. 화면에는 `components/BottleMark.js` 하나로만 부른다.
- 홈의 겨울 판(뱅쇼 · 데운 사케 · 핫 토디)은 11~2월에만 보인다. 와인 · 사케 홈의 계절 배너 문구는 `lib/apps/wine.js` · `sake.js` 의 `banners`, 위스키 홈 배너는 관리 화면(`/admin`)에서 고친다.
- 손님 화면 맨 아래 사업자 정보(푸터)는 넓은 화면에서 둥근 회색 판, 폰(480px 이하)에서 화면 끝까지 닿는 회색 띠(2026-12-22 사용자 요청). 규칙은 `app/(whisky)/globals.css` 와 `app/(lens)/light.css` 두 곳에 같게 둔다.
- 회색 판 안의 작은 칸은 흰 둥근 칸, 흰 바탕(서랍) 위의 칸은 회색 — 1px 선으로 나눈 네모 표는 쓰지 않는다(`app/(lens)/light.css` "판 안의 작은 칸").
- 화면에 새로 넣는 이모지는 2019년까지 나온 것만 쓴다. 그 뒤에 나온 것은 Windows 10 · 오래된 폰에서 빈 네모로 보인다.
- 결과 화면의 "이미지로 공유" 카드는 `lib/shareCard.js` 가 그린다. 색은 그 술의 것(`lightOf`), 위에 보틀렌즈 마크.
- 글꼴은 두 쪽 모두 Pretendard. 옆 여백은 폰에서 16px — 술 고르기 줄을 눌러 오갈 때 로고 · 칩이 움직이지 않게 두 쪽을 함께 맞춘다.

## 데이터를 새로 뽑을 때

```bash
npm run whisky:export    # DB(winelens) → whisky/data/whiskies.json, 이어서 판매처 별점 · 후기 · 가격 지우기
npm run whisky:bottles   # 새 위스키 병 사진 배경 지우기 → public/bottles
npm run whisky:photos    # 음료 사진 원본(옛 저장소 docs/design) → public/drinks · steps · drinks3d
```

- 뽑은 파일에 판매처 값이 남지 않게 `strip-source.mjs` 까지 꼭 함께 돈다.
- 병 사진은 Cafe24 `app/img/wine/catalog/whisky/` 를 주소로만 읽는다. 그 폴더를 옮기면 사진이 깨진다.
- `whisky/lib/mixes.js` 는 `lib/mixes.js` 를 그대로 내보낸다 — 섞는 규칙은 한 곳에서만 고친다.

## 비용

Claude 호출 · 힉스필드 크레딧은 횟수와 예상 금액을 먼저 말하고 승인받는다.
화면 시험은 `/api/analyze` 응답을 흉내 내서 한다(비용 0). 본인인증도 건마다 요금이 나가니 시험은 흉내로 한다.
