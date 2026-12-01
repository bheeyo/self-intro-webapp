import { useEffect, useRef, useState } from "react";
import { graphql } from "../api/client";
import { CREATE_POST, GET_STATS, LIST_POSTS } from "../api/queries";
import CheerGauge from "./CheerGauge";
import "../styles/guestbook.css";

const PAGE_SIZE = 10;
const NAME_MAX = 20;
const MESSAGE_MAX = 200;

const dateFormat = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
});

// 오류 종류별 안내 문구
function errorText(err) {
  if (err.type === "ValidationError") return err.message;
  if (err.type === "NetworkError")
    return "서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.";
  return "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

export default function Guestbook() {
  // 목록 · 게이지
  const [posts, setPosts] = useState([]);
  const [nextToken, setNextToken] = useState(null);
  const [exp, setExp] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(null);

  // 작성 폼
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [newPostId, setNewPostId] = useState(null);

  // "+10 EXP" / "LEVEL UP!" 효과
  const [effect, setEffect] = useState(null);
  const effectTimer = useRef(null);
  const effectId = useRef(0);

  // 첫 로드 (+ [다시 시도])
  useEffect(() => {
    let ignore = false;
    Promise.all([graphql(LIST_POSTS, { limit: PAGE_SIZE }), graphql(GET_STATS)])
      .then(([postData, statsData]) => {
        if (ignore) return;
        setPosts(postData.listPosts.items);
        setNextToken(postData.listPosts.nextToken);
        setExp(statsData.getStats.exp);
      })
      .catch((err) => {
        if (!ignore) setLoadError(errorText(err));
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  useEffect(() => () => clearTimeout(effectTimer.current), []);

  function retry() {
    setLoading(true);
    setLoadError(null);
    setReloadKey((k) => k + 1);
  }

  async function loadMore() {
    setLoadingMore(true);
    setMoreError(null);
    try {
      const data = await graphql(LIST_POSTS, { limit: PAGE_SIZE, nextToken });
      const items = data.listPosts.items;
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...items.filter((p) => !seen.has(p.id))];
      });
      // 글 수가 PAGE_SIZE의 배수면 빈 페이지 + 토큰이 올 수 있음 → 빈 목록이면 끝으로 처리
      setNextToken(items.length === 0 ? null : data.listPosts.nextToken);
    } catch (err) {
      setMoreError(errorText(err));
    } finally {
      setLoadingMore(false);
    }
  }

  function showEffect(levelUp) {
    effectId.current += 1;
    setEffect({ id: effectId.current, levelUp });
    clearTimeout(effectTimer.current);
    effectTimer.current = setTimeout(() => setEffect(null), 2500);
  }

  // 입력 검사 (앞뒤 공백 제거 후 길이)
  const trimmedName = name.trim();
  const trimmedMessage = message.trim();
  const nameOk = trimmedName.length >= 1 && trimmedName.length <= NAME_MAX;
  const messageOk =
    trimmedMessage.length >= 1 && trimmedMessage.length <= MESSAGE_MAX;
  const canSubmit = nameOk && messageOk && !saving;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setSubmitError(null);
    try {
      const data = await graphql(CREATE_POST, {
        name: trimmedName,
        message: trimmedMessage,
      });
      const { post, stats } = data.createPost;
      const before = stats.exp - 10;

      setPosts((prev) => [post, ...prev.filter((p) => p.id !== post.id)]);
      setNewPostId(post.id);
      setExp(stats.exp);
      setName("");
      setMessage("");
      showEffect(Math.floor(stats.exp / 100) > Math.floor(before / 100));
    } catch (err) {
      // 실패하면 입력값은 그대로 두고 안내만 표시
      setSubmitError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section id="guestbook" className="guestbook">
      <h2>방명록</h2>
      <p className="guestbook__desc">
        응원 한마디를 남기면 응원 EXP가 10 올라가요.
      </p>

      {!loading && !loadError && <CheerGauge exp={exp} effect={effect} />}

      <form className="guestbook__form" onSubmit={handleSubmit}>
        <div className="field">
          <label className="field__label" htmlFor="gb-name">
            이름
            <span
              className={`field__count${trimmedName.length > NAME_MAX ? " field__count--over" : ""}`}
            >
              {trimmedName.length}/{NAME_MAX}
            </span>
          </label>
          <input
            id="gb-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="이름 또는 닉네임"
            autoComplete="nickname"
            disabled={saving}
          />
        </div>

        <div className="field">
          <label className="field__label" htmlFor="gb-message">
            메시지
            <span
              className={`field__count${trimmedMessage.length > MESSAGE_MAX ? " field__count--over" : ""}`}
            >
              {trimmedMessage.length}/{MESSAGE_MAX}
            </span>
          </label>
          <textarea
            id="gb-message"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="응원 한마디를 남겨 주세요"
            disabled={saving}
          />
        </div>

        {submitError && (
          <p className="guestbook__error" role="alert">
            {submitError}
          </p>
        )}

        <button
          className="guestbook__submit"
          type="submit"
          disabled={!canSubmit}
        >
          {saving ? "저장 중..." : "응원 남기기"}
        </button>
      </form>

      {loading && <p className="guestbook__status">불러오는 중...</p>}

      {loadError && (
        <div className="guestbook__status">
          <p className="guestbook__error">{loadError}</p>
          <button className="guestbook__more" type="button" onClick={retry}>
            다시 시도
          </button>
        </div>
      )}

      {!loading && !loadError && posts.length === 0 && (
        <p className="guestbook__status">첫 응원을 남겨 주세요!</p>
      )}

      {posts.length > 0 && (
        <ul className="guestbook__list">
          {posts.map((post) => (
            <li
              key={post.id}
              className={`post${post.id === newPostId ? " post--new" : ""}`}
            >
              <div className="post__head">
                <span className="post__name">{post.name}</span>
                <time className="post__date" dateTime={post.createdAt}>
                  {dateFormat.format(new Date(post.createdAt))}
                </time>
              </div>
              <p className="post__message">{post.message}</p>
            </li>
          ))}
        </ul>
      )}

      {moreError && (
        <p className="guestbook__error guestbook__status">{moreError}</p>
      )}

      {nextToken && !loading && !loadError && (
        <button
          className="guestbook__more"
          type="button"
          onClick={loadMore}
          disabled={loadingMore}
        >
          {loadingMore ? "불러오는 중..." : "더 보기"}
        </button>
      )}
    </section>
  );
}
