import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronDown,
  CheckCircle2,
  Play,
  FileQuestion,
  Lock,
  ListVideo,
  PanelRightOpen,
  PanelRightClose,
  MessageCircle,
  Clock,
} from 'lucide-react';
import { groupedLessons } from './hierarchy';
import { percent } from './logic';
import './lesson-studio.css';
import { columns, rows, phases, tracePattern } from './integrations/frameio/trace';

export function CourseHeader({ title, focus, onFocus }) {
  return (
    <header className="study-heading">
      <div>
        <Link to="/app/learning">
          <ChevronLeft size={16} /> My learning
        </Link>
        <h1>{title}</h1>
      </div>
      <button
        className="study-focus"
        aria-label={focus ? 'Show course content' : 'Focus mode'}
        aria-pressed={focus}
        onClick={onFocus}
      >
        {focus ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}
        <span>{focus ? 'Show course content' : 'Focus mode'}</span>
      </button>
    </header>
  );
}

export function Outline({ lessons, chapters, topics, current, select, assessment, onQuestions }) {
  const prerequisite = lessons.find((l) => !l.done || !l.passed);
  const done = lessons.filter((l) => l.done && l.passed).length;
  const progress = percent(done, lessons.length);
  const groups = groupedLessons(lessons, chapters, topics);
  const [expanded, setExpanded] = useState(true);
  const selectLesson = (id) => {
    select(id);

    requestAnimationFrame(() =>
      document.querySelector('.playercard')?.scrollIntoView({ block: 'nearest' }),
    );
  };
  return (
    <aside className="card study-outline">
      <div className="study-progress">
        <span
          role="progressbar"
          aria-label="Course progress"
          aria-valuenow={progress}
          style={{ '--completed': progress + '%' }}
        >
          <b>{progress}%</b>
        </span>
        <div>
          <strong>Your progress</strong>
          <small>
            {done} of {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'} completed
          </small>
        </div>
        <progress max="100" value={progress} aria-hidden="true" />
      </div>
      <button
        className="outline-toggle"
        aria-expanded={expanded}
        aria-controls="lesson-list"
        onClick={() => setExpanded(!expanded)}
      >
        <ListVideo size={21} /> Course content{' '}
        <small>
          {groups.length} {groups.length === 1 ? 'chapter' : 'chapters'}
        </small>
      </button>
      <div id="lesson-list" hidden={!expanded}>
        {groups.map((g, i) => (
          <details key={g.id} open>
            <summary>
              <div>
                Chapter {i + 1}
                <small>
                  {g.title === 'Untitled chapter' ? (i === 0 ? 'Getting started' : '') : g.title}
                </small>
              </div>
              <span>
                {g.topics.reduce(
                  (sum, t) => sum + t.lessons.filter((l) => l.done && l.passed).length,
                  0,
                )}
                /{g.topics.reduce((sum, t) => sum + t.lessons.length, 0)}
              </span>
              <ChevronDown size={16} />
            </summary>
            {g.topics.map((t) => (
              <div key={t.id}>
                {t.title && t.title.toLowerCase() !== 'untitled subtopic' && <h4>{t.title}</h4>}
                {t.lessons.map((l) => (
                  <React.Fragment key={l.id}>
                    <button
                      className="outline-item"
                      aria-current={l.id === current?.id ? 'step' : undefined}
                      disabled={l.locked}
                      onClick={() => selectLesson(l.id)}
                    >
                      <span>
                        {l.locked ? (
                          <Lock size={15} />
                        ) : l.done ? (
                          <CheckCircle2 size={17} />
                        ) : (
                          <Play size={14} fill="currentColor" />
                        )}
                      </span>
                      <div>
                        {l.title}
                        <small>
                          <Clock size={12} /> {l.duration} min
                          {l.done
                            ? ' · Completed'
                            : l.id === current?.id
                              ? ' · Current lesson'
                              : ''}
                        </small>
                        {l.locked && prerequisite && (
                          <small className="lesson-requirement">
                            {prerequisite.done
                              ? 'Pass “' + prerequisite.quiz.title + '”'
                              : 'Complete “' + prerequisite.title + '”'}{' '}
                            first
                          </small>
                        )}
                      </div>
                    </button>
                    {l.quiz && (
                      <button
                        className="outline-item"
                        disabled={l.locked || !l.done}
                        onClick={() => assessment(l)}
                      >
                        <span>
                          <FileQuestion size={16} />
                        </span>
                        <div>
                          {l.quiz.title}
                          <small>{l.passed ? 'Passed' : 'Required assessment'}</small>
                        </div>
                      </button>
                    )}
                  </React.Fragment>
                ))}
              </div>
            ))}
          </details>
        ))}
      </div>
      {current && (
        <button className="outline-questions" onClick={onQuestions}>
          <MessageCircle size={16} /> Lesson Q&amp;A
        </button>
      )}
    </aside>
  );
}

// Each contour represents one layer of a twisted hollow print.
export const PrintIllustration = React.memo(function PrintIllustration() {
  const layers = Array.from({ length: 66 }, (_, i) => {
    const t = i / 65;
    const radius = 77 + 39 * Math.pow(2 * t - 1, 2) + 12 * t;
    const points = Array.from({ length: 129 }, (_, j) => {
      const a = (j * Math.PI) / 64;
      const r = radius * (1 + (0.035 + 0.06 * t) * Math.cos(5 * a + t * 5));
      return [
        (168 + r * Math.cos(a)).toFixed(1),
        (297 - t * 249 + 0.29 * r * Math.sin(a)).toFixed(1),
      ].join(',');
    });
    return (
      <polygon
        key={i}
        points={points.join(' ')}
        fill="#191812"
        stroke="url(#print-thread)"
        strokeWidth="1.45"
      />
    );
  });
  return (
    <svg className="print-art" viewBox="0 0 336 337" aria-hidden="true">
      <defs>
        <linearGradient id="print-thread">
          <stop stopColor="#d5a441" />
          <stop offset=".32" stopColor="#f4d27e" />
          <stop offset=".6" stopColor="#d5a441" />
          <stop offset="1" stopColor="#f4d27e" />
        </linearGradient>
      </defs>
      {layers}
    </svg>
  );
});

const MARK_SPOTS = [
  { top: '12%', left: '8%' },
  { top: '16%', left: '58%' },
  { top: '46%', left: '34%' },
  { top: '68%', left: '12%' },
  { top: '66%', left: '56%' },
  { top: '30%', left: '62%' },
];

export function ViewerMark({ label, onTamper }) {
  const canvas = React.useRef(null);
  const badge = React.useRef(null);
  const [spot, setSpot] = useState(0);

  useEffect(() => {
    const node = canvas.current;
    const pill = badge.current;
    if (!node) return;
    const context = node.getContext('2d');
    if (!context) return;
    const pixels = context.createImageData(columns, rows);
    let phase = 0;
    function draw() {
      tracePattern(label, phase).forEach((sign, i) => {
        const offset = i * 4;
        pixels.data.fill(sign > 0 ? 255 : 0, offset, offset + 3);
        pixels.data[offset + 3] = 255;
      });
      context.putImageData(pixels, 0, 0);
      phase = (phase + 1) % phases;
    }
    draw();
    const id = window.setInterval(draw, 11000);
    const moveId = window.setInterval(() => setSpot((n) => (n + 1) % MARK_SPOTS.length), 7000);
    const parent = node.parentElement;
    function checkNode(el) {
      if (!el || !el.isConnected) return false;
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        Number(style.opacity) > 0.005 &&
        rect.width >= 16 &&
        rect.height >= 16
      );
    }
    function checkIntegrity() {
      if (!checkNode(node) || (pill && !checkNode(pill))) {
        onTamper?.();
      }
    }
    const observer =
      parent && typeof MutationObserver !== 'undefined'
        ? new MutationObserver(checkIntegrity)
        : null;
    observer?.observe(parent, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden'],
    });
    const integrityId = window.setInterval(checkIntegrity, 2500);
    return () => {
      window.clearInterval(id);
      window.clearInterval(moveId);
      window.clearInterval(integrityId);
      observer?.disconnect();
    };
  }, [label, onTamper]);

  const pos = MARK_SPOTS[spot];
  return (
    <>
      <canvas
        ref={canvas}
        className="viewer-mark"
        width={columns}
        height={rows}
        aria-hidden="true"
      />
      <div
        ref={badge}
        className="viewer-mark-dynamic"
        style={{ top: pos.top, left: pos.left }}
        aria-hidden="true"
      >
        {label}
      </div>
    </>
  );
}

export function lessonPresentation(lesson) {
  if (lesson.id !== '47f058d9-8014-4828-8610-b0852e458a6a' || lesson.title.trim() !== 'tetst')
    return lesson;
  return {
    ...lesson,
    title: 'Introduction to 3D printing',
    description:
      "Get familiar with the fundamentals of 3D printing, how additive manufacturing works, and the tools you'll use throughout the course.",
    objectives: [
      'Understand how a digital model becomes a physical object.',
      'Explore the core components of a 3D printer.',
      'Get ready for your first practical printing workflow.',
    ],
  };
}

function Notes({ storageKey }) {
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  useEffect(() => {
    try {
      setText(localStorage.getItem(storageKey) || '');
    } catch {
      setFailed(true);
    }
  }, [storageKey]);
  function update(e) {
    const value = e.target.value;
    setText(value);
    try {
      if (value) localStorage.setItem(storageKey, value);
      else localStorage.removeItem(storageKey);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  return (
    <div className="studio-notes" data-clarity-mask="true">
      <textarea
        aria-label="My lesson notes"
        placeholder="Write your notes for this lesson…"
        value={text}
        onChange={update}
      />
      <small role="status">
        {failed
          ? 'Unable to save notes. Copy them before leaving.'
          : 'Notes save automatically on this device.'}
      </small>
    </div>
  );
}

export function LessonDetails({ lesson, userId, tab, changeTab, children }) {
  const tabs = ['Overview', 'My notes', 'Q&A'];
  function move(e, i) {
    const next = { ArrowRight: (i + 1) % 3, ArrowLeft: (i + 2) % 3, Home: 0, End: 2 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    changeTab(next);
    e.currentTarget.parentElement.children[next].focus();
  }
  return (
    <>
      <div className="studio-tabs" role="tablist" aria-label="Lesson details">
        {tabs.map((name, i) => (
          <button
            key={name}
            id={'lesson-tab-' + i}
            role="tab"
            aria-selected={tab === i}
            tabIndex={tab === i ? 0 : -1}
            aria-controls={'lesson-panel-' + i}
            onKeyDown={(e) => move(e, i)}
            onClick={() => changeTab(i)}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="lesson-panel-0"
        aria-labelledby="lesson-tab-0"
        hidden={tab !== 0}
        className="studio-overview"
      >
        <p>{lesson.description || 'No lesson description yet.'}</p>
        {lesson.objectives?.length > 0 && (
          <div>
            <h3>What you'll learn</h3>
            <ul>
              {lesson.objectives.map((goal) => (
                <li key={goal}>
                  <Check size={14} />
                  {goal}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div role="tabpanel" id="lesson-panel-1" aria-labelledby="lesson-tab-1" hidden={tab !== 1}>
        <Notes storageKey={'lesson-notes:' + userId + ':' + lesson.id} />
      </div>
      <div role="tabpanel" id="lesson-panel-2" aria-labelledby="lesson-tab-2" hidden={tab !== 2}>
        {children}
      </div>
    </>
  );
}
