// 이 앱의 바깥 주소 — 미리보기 그림(og:image)처럼 절대 주소가 필요한 곳의 기준.
// 배포하면 NEXT_PUBLIC_SITE_URL 이나 Vercel 의 운영 주소를 쓴다. 카톡은 localhost 를 열 수 없어서 미리보기는 배포한 뒤에야 보인다.
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:5700");
