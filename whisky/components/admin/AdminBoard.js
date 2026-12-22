"use client";

// 어드민 공유방 — 회원이 올린 레시피 찾기(제목 · 닉네임 · 위스키) · 보이는 글/숨긴 글 거르기 · 한 글 자세히(사진 · 재료 ·
// 만드는 법 · 댓글) · 숨기기/다시 보이기 · 지우기(사진 · 댓글까지) · 댓글 지우기.
// API 는 app/api/admin/board(글) · app/api/admin/board/comments(댓글). 숨긴 글은 공유방 목록 · 글 화면에서 빠진다.

import { useEffect, useState } from "react";
import { adminApi, stamp } from "./api";
import { AVATARS } from "@/whisky/lib/member";

const STATUS = { public: "보이는 중", hidden: "숨김" };
const FILTERS = [
  { value: "", label: "전체" },
  { value: "public", label: "보이는 글" },
  { value: "hidden", label: "숨긴 글" },
];
const LIMIT = 100; // app/api/admin/board 가 한 번에 주는 수

const amountOf = (x) => (x.unit === "조금" ? "조금" : `${x.amount}${x.unit === "비율" ? " 비율" : x.unit}`);

export default function AdminBoard() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null); // 자세히 보는 글
  const [comments, setComments] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setError("");
    adminApi("GET", `/api/admin/board?q=${encodeURIComponent(q.trim())}&status=${status}`)
      .then((d) => {
        setData(d);
        setOpen((o) => (o ? d.items.find((p) => p.id === o.id) || null : null));
      })
      .catch((e) => setError(e.message));
  };

  // 글자를 멈추고 잠시 뒤에 찾는다
  useEffect(() => {
    const id = setTimeout(load, 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status]);

  // 고른 글의 댓글
  const openId = open?.id;
  useEffect(() => {
    setComments(null);
    if (!openId) return;
    let live = true;
    adminApi("GET", `/api/admin/board/comments?post=${encodeURIComponent(openId)}`)
      .then((d) => live && setComments(d.items))
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [openId]);

  async function act(fn) {
    setBusy(true);
    try {
      await fn();
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const toggle = (p) => act(() => adminApi("PATCH", "/api/admin/board", { id: p.id, status: p.status === "hidden" ? "public" : "hidden" }));
  const remove = (p) => {
    if (!window.confirm(`"${p.title}" 글을 지울까요? 사진과 댓글까지 지워지고 되돌릴 수 없어요.`)) return;
    act(async () => {
      await adminApi("DELETE", `/api/admin/board?id=${encodeURIComponent(p.id)}`);
      setOpen(null);
    });
  };
  const removeComment = (c) => {
    if (!window.confirm(`${c.author?.nickname || "회원"}님의 댓글을 지울까요? 되돌릴 수 없어요.`)) return;
    const post = open.id;
    act(async () => {
      await adminApi("DELETE", `/api/admin/board/comments?id=${encodeURIComponent(c.id)}&post=${encodeURIComponent(post)}`);
      setComments((list) => (list ? list.filter((x) => x.id !== c.id) : list));
    });
  };

  return (
    <>
      <h1 className="admin-title">공유방</h1>
      <p className="admin-sub">회원이 올린 레시피와 댓글이에요. 숨긴 글은 공유방에서 보이지 않고 다시 보이게 할 수 있어요. 지우면 사진과 댓글까지 없어지고 되돌릴 수 없어요.</p>

      <div className="admin-tools">
        <label className="search-field admin-search">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="제목 · 닉네임 · 위스키로 찾기" aria-label="제목 · 닉네임 · 위스키로 찾기" />
        </label>
        <div className="chips">
          {FILTERS.map((f) => (
            <button key={f.value} className={`chip ${status === f.value ? "is-on" : ""}`} aria-pressed={status === f.value} onClick={() => setStatus(f.value)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="note warn">{error}</p>}

      <div className={`admin-split ${open ? "has-open" : ""}`}>
        <section className="acard">
          <h2>{data ? `글 ${data.total.toLocaleString()}개${data.hidden ? ` · 숨김 ${data.hidden.toLocaleString()}개` : ""}` : "불러오는 중"}</h2>
          {data && !data.items.length && <p className="note dim">{data.total ? "맞는 글이 없어요." : "아직 올라온 글이 없어요."}</p>}
          {data?.items.length > 0 && (
            <div className="atable-wrap">
              <table className="atable">
                <thead>
                  <tr>
                    <th>제목</th>
                    <th>위스키</th>
                    <th>쓴 사람</th>
                    <th className="num">좋아요</th>
                    <th className="num">댓글</th>
                    <th>상태</th>
                    <th>올린 때</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => (
                    <tr key={p.id} className={open?.id === p.id ? "is-on" : ""} onClick={() => setOpen(p)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setOpen(p)}>
                      <td className="clip">{p.title}</td>
                      <td className="clip">{p.whisky?.name || "-"}</td>
                      <td>
                        <span className="who">
                          <span className="avatar s" style={{ "--av": AVATARS[p.author?.avatar] }}>{(p.author?.nickname || "?").slice(0, 1)}</span>
                          {p.author?.nickname || "-"}
                        </span>
                      </td>
                      <td className="num">{p.likes || 0}</td>
                      <td className="num">{p.comments || 0}</td>
                      <td><span className={`badge ${p.status === "hidden" ? "stop" : "ok"}`}>{STATUS[p.status] || p.status}</span></td>
                      <td>{stamp(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data?.items.length >= LIMIT && <p className="note dim">최근 {LIMIT}개까지 보여요. 더 오래된 글은 찾기로 좁혀 주세요.</p>}
        </section>

        {open && (
          <aside className="acard member-detail post-detail" aria-label={`${open.title} 자세히`}>
            <div className="who big">
              <span className="avatar" style={{ "--av": AVATARS[open.author?.avatar] }}>{(open.author?.nickname || "?").slice(0, 1)}</span>
              <span>
                <strong>{open.title}</strong>
                <small>{open.author?.nickname || "-"} · {stamp(open.createdAt)}</small>
              </span>
              <button className="icon-btn" onClick={() => setOpen(null)} aria-label="닫기">✕</button>
            </div>
            {open.images?.length > 0 && (
              <div className="post-thumbs">
                {open.images.map((im, i) => (
                  <a key={im.l || i} href={im.l} target="_blank" rel="noreferrer" aria-label={`사진 ${i + 1} 크게 보기`}>
                    <img src={im.s} alt="" loading="lazy" />
                  </a>
                ))}
              </div>
            )}
            <dl className="facts-list">
              <dt>상태</dt><dd><span className={`badge ${open.status === "hidden" ? "stop" : "ok"}`}>{STATUS[open.status] || open.status}</span></dd>
              <dt>위스키</dt><dd>{open.whisky?.name || "-"}</dd>
              <dt>재료</dt><dd>{open.parts?.map((x) => `${x.name} ${amountOf(x)}`).join(" · ") || "-"}</dd>
              <dt>만드는 법</dt><dd className="pre">{open.steps || "-"}</dd>
              <dt>한마디</dt><dd>{open.note || "-"}</dd>
              <dt>맛</dt><dd>{open.moods?.join(" · ") || "-"}</dd>
              <dt>좋아요</dt><dd>{open.likes || 0}</dd>
              <dt>회원 번호</dt><dd className="mono">{open.memberId || "-"}</dd>
            </dl>
            <div className="detail-actions">
              {open.status === "public" ? (
                <a className="btn-ghost s" href={`/board/${open.id}`} target="_blank" rel="noreferrer">공유방에서 보기</a>
              ) : (
                <span className="note dim">숨긴 글은 공유방에서 안 보여요</span>
              )}
              <span className="post-acts">
                <button className="btn-ghost s" disabled={busy} onClick={() => toggle(open)}>{open.status === "hidden" ? "다시 보이기" : "숨기기"}</button>
                <button className="btn-danger" disabled={busy} onClick={() => remove(open)}>지우기</button>
              </span>
            </div>

            <h3 className="post-comments-title">댓글 {comments ? comments.length : open.comments || 0}</h3>
            {comments === null ? (
              <p className="note dim">불러오는 중</p>
            ) : !comments.length ? (
              <p className="note dim">댓글이 없어요.</p>
            ) : (
              <ul className="admin-comments">
                {comments.map((c) => (
                  <li key={c.id}>
                    <div className="admin-comment-head">
                      <strong>{c.author?.nickname || "-"}</strong>
                      <small>{stamp(c.createdAt)}</small>
                      <button className="btn-ghost s" disabled={busy} onClick={() => removeComment(c)}>지우기</button>
                    </div>
                    <p>{c.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}
      </div>
    </>
  );
}
