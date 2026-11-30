// lib/ 의 확장자 없는 상대 경로(import "./claude")를 Node 로 직접 읽게 해 준다 — Next 번들러 없이 lib 를 부르는 시험 스크립트용.
//   node --env-file=.env.local --import ./scripts/_ext-register.mjs scripts/<스크립트>.mjs
import { register } from "node:module";

const hook = `
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (err) {
    if (err?.code === "ERR_MODULE_NOT_FOUND" && /^\\.\\.?\\//.test(specifier) && !/\\.[a-z]+$/i.test(specifier)) {
      return next(specifier + ".js", context);
    }
    throw err;
  }
}`;

register(`data:text/javascript,${encodeURIComponent(hook)}`, import.meta.url);
