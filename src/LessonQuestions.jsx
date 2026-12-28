import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Globe, Lock, MessageCircle, RefreshCw, Send } from 'lucide-react';
import { db } from './lib';
import './lesson.css';

function Reply({ item, onSaved }) {
  const [text, setText] = useState(item.answer || '');
  const [shared, setShared] = useState(item.shared);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { error } = await db.rpc('answer_lesson_question', {
        qid: item.id,
        response: text.trim(),
        publish: shared,
        expected_revision: item.revision,
      });
      if (error) throw error;
      onSaved();
    } catch {
      setError('Could not save. Refresh to check for newer answers.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save}>
      <textarea
        aria-label="Instructor answer"
        placeholder="Write your answer…"
        value={text}
        required
        maxLength={5000}
        onChange={(e) => setText(e.target.value)}
        disabled={busy}
      />
      <div className="qa-actions">
        <label>
          <input
            type="checkbox"
            checked={shared}
            disabled={busy}
            onChange={(e) => setShared(e.target.checked)}
          />{' '}
          Share question and answer with the class
        </label>
        <button
          className="btn"
          disabled={busy || !text.trim() || (text.trim() === item.answer && shared === item.shared)}
        >
          <Check size={16} />
          {busy ? 'Saving…' : shared ? 'Save for class' : 'Save privately'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

export default function LessonQuestions({ lessonId = null, admin = false, target = null }) {
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState('All');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const seq = ++request.current;
    setLoading(true);
    setError('');
    try {
      const { data, error } = await db.rpc('lesson_inbox', { lid: lessonId });
      if (error) throw error;
      if (seq === request.current) setItems(data);
    } catch {
      if (seq === request.current) setError('Could not load questions. Please refresh.');
    } finally {
      if (seq === request.current) setLoading(false);
    }
  }, [lessonId]);
  useEffect(() => {
    if (!db) return;
    refresh();
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      request.current++;
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh]);
  async function ask(e) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setNotice('');
    try {
      const { error } = await db
        .from('lesson_questions')
        .insert({ lesson_id: lessonId, question: text.trim() });
      if (error) throw error;
      setText('');
      setFilter('Mine');
      setNotice('Question sent privately to your instructor.');
      await refresh();
    } catch {
      setError('Your question could not be sent. Please try again.');
    } finally {
      setSending(false);
    }
  }
  const highlighted = useRef(null);
  const opened = useRef(false);
  useEffect(() => {
    if (!target || opened.current || !highlighted.current) return;
    opened.current = true;
    highlighted.current.focus({ preventScroll: true });
    highlighted.current.scrollIntoView({ block: 'center' });
  }, [target, items]);
  if (!db) return <div className="card lesson-qa">Questions are unavailable in preview mode.</div>;
  const filters = admin ? ['All', 'Unanswered', 'Private', 'Shared'] : ['All', 'Mine', 'Shared'];
  const visible = items.filter(
    (q) =>
      filter === 'All' ||
      (filter === 'Mine' && q.mine) ||
      (filter === 'Unanswered' && !q.answer) ||
      (filter === 'Private' && !q.shared) ||
      (filter === 'Shared' && q.shared),
  );
  return (
    <section className="card lesson-qa" aria-label="Lesson questions">
      <header>
        <span>
          <MessageCircle size={21} />
        </span>
        <div>
          <h2>{admin ? 'Student questions' : 'Lesson Q&A'}</h2>
          <p>
            {admin
              ? 'Answers are private unless you share them with the class.'
              : 'Ask your instructor privately or read class answers.'}
          </p>
        </div>
        <button
          className="iconbtn"
          disabled={loading}
          onClick={refresh}
          aria-label="Refresh questions"
        >
          <RefreshCw size={17} />
        </button>
      </header>
      {!admin && (
        <form className="qa-compose" onSubmit={ask}>
          <textarea
            aria-label="Your question"
            placeholder="What’s your question about this lesson?"
            required
            maxLength={2000}
            value={text}
            disabled={sending}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="qa-actions">
            <small>
              <Lock size={14} /> Shared with the class only if your instructor publishes it
              anonymously.
            </small>
            <button className="btn" disabled={!text.trim() || sending}>
              <Send size={15} />
              {sending ? 'Sending…' : 'Ask question'}
            </button>
          </div>
        </form>
      )}
      {notice && <p role="status">{notice}</p>}
      {(admin || items.length > 0) && (
        <div className="qa-tabs">
          {filters.map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {(admin || loading || items.length > 0) && !visible.length && !error && (
        <p className="qa-empty">
          {loading
            ? 'Loading questions…'
            : filter === 'All'
              ? 'No questions yet.'
              : 'No questions in this view.'}
        </p>
      )}
      {visible.map((q) => (
        <article
          key={q.id}
          tabIndex={-1}
          ref={q.id === target ? highlighted : null}
          className={q.id === target ? 'reply-highlight' : undefined}
        >
          {admin && (
            <small>
              {q.course} · {q.lesson}
            </small>
          )}
          <div className="qa-byline">
            <strong>{admin ? q.author || 'Student' : q.mine ? 'You' : 'Classmate'}</strong>
            <time dateTime={q.created_at}>
              {new Date(q.created_at).toLocaleDateString('en-IN', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </time>
            <span>
              {q.shared ? <Globe size={13} /> : <Lock size={13} />}
              {q.shared ? 'Shared' : 'Private'}
              {!q.answer ? ' · Awaiting reply' : ''}
            </span>
          </div>
          <p className="qa-text">{q.question}</p>
          {admin ? (
            <Reply
              key={q.revision}
              item={q}
              onSaved={() => {
                setNotice('Answer saved.');
                refresh();
              }}
            />
          ) : (
            q.answer && (
              <div className="qa-answer">
                <strong>Instructor</strong>
                <p className="qa-text">{q.answer}</p>
              </div>
            )
          )}
        </article>
      ))}
    </section>
  );
}
