import { MongoClient } from "mongodb";
import { env } from "./env.js";
import { APP } from "./appProfile.js";

let clientPromise = null;

export function getDb() {
  const uri = env("MONGODB_URI");
  if (!uri) return null;
  if (!clientPromise) {
    // dev 핫리로드에서 커넥션 누수 방지
    if (process.env.NODE_ENV === "development") {
      if (!global._wlMongoPromise) {
        global._wlMongoPromise = new MongoClient(uri).connect();
      }
      clientPromise = global._wlMongoPromise;
    } else {
      clientPromise = new MongoClient(uri).connect();
    }
  }
  // 제 DB 가 정해진 앱(보틀렌즈)은 앱 설정의 이름을, 나머지는 MONGODB_DB 를 쓴다
  return clientPromise.then((c) => c.db(APP.db || env("MONGODB_DB", "winelens")));
}
