import SignupFlow from "@/whisky/components/SignupFlow";
import { PROVIDERS } from "@/whisky/lib/member";

export const metadata = { title: "가입하기 — 보틀렌즈" };

export default async function SignupPage({ searchParams }) {
  const { p } = await searchParams;
  return <SignupFlow provider={Object.hasOwn(PROVIDERS, p || "") ? p : "email"} />;
}
