import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  FileQuestion,
  FolderOpen,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  Video,
} from 'lucide-react';
import LessonVideo from './LessonVideo';
import { megaEmbed } from '../supabase/functions/_shared/frame-share.js';
import { save, remove, uid, demo, rpc } from './lib';
import { orderedLessons } from './hierarchy';
import { frameCall } from './media';
import { normalizeFrameShare } from './integrations/frameio/links';
import { askConfirm, showAlert } from './components/ConfirmDialog';

export function MediaField({ lesson, onChange, onError, onBusy = () => {} }) {
  const [url, setUrl] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  React.useEffect(() => {
    let active = true;
    setLoaded(false);
    setUrl('');
    setSaved(false);
    if (!lesson?.persisted || demo) return;

    frameCall({ action: 'get', lesson_id: lesson.id })
      .then((r) => {
        if (active) {
          setUrl(r.url || '');
          setSaved(!!r.ready);
        }
      })
      .catch((e) => {
        if (active) onError(e.message);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [lesson?.id, lesson?.persisted]);

  const preview = megaEmbed(url);

  async function submit() {
    try {
      const validated = normalizeFrameShare(url);
      setBusy(true);
      onBusy(true);
      if (demo) {
        onChange({ frameio_ready: true });
        setSaved(true);
        return;
      }
      const r = await frameCall({ action: 'save', lesson_id: lesson.id, url: validated });
      setUrl(validated);
      onChange({ frameio_ready: r.ready });
      setSaved(!!r.ready);
      onError('Video saved for inline playback.');
    } catch (e) {
      onError(e.message);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  async function clear() {
    const confirmed = await askConfirm({
      title: 'Remove video link?',
      message: 'Remove the video link from this lesson?',
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!confirmed) return;

    try {
      setBusy(true);
      onBusy(true);
      if (!demo) {
        await frameCall({ action: 'remove', lesson_id: lesson.id });
      }
      setUrl('');
      setSaved(false);
      onChange({ frameio_ready: false });
    } catch (e) {
      onError(e.message);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <div className="mediafield frameio-field">
      <h3>Lesson video</h3>
      <p className="muted">
        Paste a MEGA iframe or embed URL, including the key after #. Frame.io review links and V4
        file IDs also work.
      </p>

      <label className="field">
        <span>Video link, embed code or file ID</span>
        <input
          type="text"
          placeholder="https://mega.nz/embed/…#…"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setSaved(false);
          }}
          disabled={busy || (!demo && !loaded)}
        />
      </label>

      {preview && (
        <div className="mega-preview">
          <LessonVideo src={preview} title="Lesson preview" />
        </div>
      )}

      <div className="actions">
        <button
          type="button"
          className="btn"
          disabled={busy || !url.trim() || (!demo && !lesson.persisted)}
          onClick={submit}
        >
          {busy ? 'Saving…' : 'Save video file'}
        </button>
        <button
          type="button"
          className="btn secondary"
          disabled={busy || (!saved && !lesson.frameio_ready)}
          onClick={clear}
        >
          Remove video
        </button>
      </div>

      <p className="muted small">
        {saved ? 'Video linked. ' : url.trim() ? 'Unsaved link. ' : ''}
        Viewers can copy shared links, including the MEGA key.
      </p>
      <p className="muted small">
        <ShieldCheck size={14} /> Inline video is not DRM-protected: screenshots, capture, or
        copying temporary media URLs cannot be prevented.
      </p>
    </div>
  );
}

export function Builder({
  course,
  chapters,
  topics,
  lessons,
  assessments,
  mutate,
  LessonForm,
  QuizForm,
  onClose,
}) {
  const [sel, setSel] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const cs = chapters
    .filter((c) => c.course_id === course.id)
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const ts = topics.filter((t) => cs.some((c) => c.id === t.chapter_id));
  const ordered = orderedLessons(lessons, cs, ts);

  const chosen =
    sel?.kind === 'lesson'
      ? lessons.find((l) => l.id === sel.id) || sel.record
      : sel?.kind === 'quiz'
        ? assessments.find((a) => a.id === sel.id) || sel.record
        : null;

  const choose = (kind, record) => {
    setSel({ kind, id: record.id, record });
    setText(record.title || '');
  };

  async function addChapter() {
    const c = {
      id: uid(),
      course_id: course.id,
      title: 'Untitled chapter',
      description: '',
      position: Math.max(0, ...cs.map((x) => x.position)) + 1,
    };
    if (await mutate(() => save('chapters', c))) {
      choose('chapter', c);
    }
  }

  async function addTopic(c) {
    const t = {
      id: uid(),
      chapter_id: c.id,
      title: 'Untitled subtopic',
      position: Math.max(0, ...ts.filter((x) => x.chapter_id === c.id).map((x) => x.position)) + 1,
    };
    if (await mutate(() => save('subtopics', t))) {
      choose('subtopic', t);
    }
  }

  function addLesson(t) {
    choose('lesson', {
      id: uid(),
      course_id: course.id,
      subtopic_id: t.id,
      title: '',
      description: '',
      duration: 0,
      position: Math.max(0, ...lessons.map((x) => x.position)) + 1,
      video_path: '',
    });
  }

  function quiz(l, chapter = false) {
    if (!l) return;
    const a = assessments.find((item) => item.lesson_id === l.id);
    choose(
      'quiz',
      a || {
        id: uid(),
        lesson_id: l.id,
        title: chapter ? 'Chapter assessment' : 'Knowledge check',
        pass_percent: 70,
        questions: [{ prompt: '', options: ['', '', '', ''], answer: 0 }],
      },
    );
  }

  async function move(table, rows, i, dir) {
    const a = rows[i];
    const b = rows[i + dir];
    if (!b || busy) return;

    setBusy(true);
    try {
      await mutate(
        () => rpc('swap_curriculum', { kind: table, first_id: a.id, second_id: b.id }),
        'Order updated.',
      );
    } finally {
      setBusy(false);
    }
  }

  const controls = (table, rows, i) => (
    <span className="treecontrols">
      <button
        aria-label="Move up"
        disabled={i === 0 || busy}
        onClick={() => move(table, rows, i, -1)}
      >
        <ChevronUp size={14} />
      </button>
      <button
        aria-label="Move down"
        disabled={i === rows.length - 1 || busy}
        onClick={() => move(table, rows, i, 1)}
      >
        <ChevronDown size={14} />
      </button>
    </span>
  );

  return (
    <section className="builder">
      <header className="builderhead">
        <div>
          <button className="textbutton" onClick={onClose}>
            <ArrowLeft size={15} /> Back to courses
          </button>
          <div className="kicker">CURRICULUM STUDIO</div>
          <h2>{course.title}</h2>
          <p className="muted">
            {cs.length} chapter{cs.length !== 1 ? 's' : ''} · {ts.length} subtopic
            {ts.length !== 1 ? 's' : ''} · {lessons.length} lesson{lessons.length !== 1 ? 's' : ''}
          </p>
        </div>

        <div className="actions">
          <a className="btn secondary" href={'/app/learn/' + course.id}>
            <Eye size={16} /> Preview
          </a>
          <button
            className="btn"
            onClick={() =>
              mutate(
                () => save('courses', { ...course, published: !course.published }),
                course.published ? 'Course unpublished' : 'Course published',
              )
            }
          >
            {course.published ? 'Unpublish' : 'Publish course'}
          </button>
        </div>
      </header>

      <div className="buildergrid">
        <aside className="buildertree">
          <div className="treehead">
            <b>Curriculum</b>
            <button className="iconbtn" title="Add chapter" onClick={addChapter}>
              <Plus size={19} />
            </button>
          </div>

          {cs.map((c, i) => {
            const subs = ts
              .filter((t) => t.chapter_id === c.id)
              .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
            const last = ordered.filter((l) => subs.some((t) => t.id === l.subtopic_id)).at(-1);

            return (
              <div className="treechapter" key={c.id}>
                <div className="treerow">
                  <button
                    className={'treeitem ' + (sel?.id === c.id ? 'chosen' : '')}
                    onClick={() => choose('chapter', c)}
                  >
                    <FolderOpen size={17} />
                    <span>
                      {i + 1}. {c.title}
                    </span>
                  </button>
                  {controls('chapters', cs, i)}
                </div>

                {subs.map((t, j) => {
                  const ls = lessons
                    .filter((l) => l.subtopic_id === t.id)
                    .sort((a, b) => a.position - b.position);

                  return (
                    <div className="treesub" key={t.id}>
                      <div className="treerow">
                        <button
                          className={'treeitem ' + (sel?.id === t.id ? 'chosen' : '')}
                          onClick={() => choose('subtopic', t)}
                        >
                          <Layers size={15} />
                          <span>
                            {i + 1}.{j + 1} {t.title}
                          </span>
                        </button>
                        {controls('subtopics', subs, j)}
                      </div>

                      {ls.map((l, k) => {
                        const a = assessments.find((x) => x.lesson_id === l.id);
                        return (
                          <React.Fragment key={l.id}>
                            <div className="treerow lessonnode">
                              <button
                                className={'treeitem ' + (sel?.id === l.id ? 'chosen' : '')}
                                onClick={() => choose('lesson', l)}
                              >
                                <Video size={15} />
                                <span>{l.title}</span>
                              </button>
                              {controls('lessons', ls, k)}
                            </div>
                            {a && (
                              <button
                                className={
                                  'treeitem assessmentnode ' + (sel?.id === a.id ? 'chosen' : '')
                                }
                                onClick={() => choose('quiz', a)}
                              >
                                <FileQuestion size={15} />
                                <span>{a.title}</span>
                              </button>
                            )}
                          </React.Fragment>
                        );
                      })}

                      <button className="treeadd" onClick={() => addLesson(t)}>
                        <Plus size={14} /> Add video lesson
                      </button>
                    </div>
                  );
                })}

                <button className="treeadd" onClick={() => addTopic(c)}>
                  <Plus size={14} /> Add subtopic
                </button>
                <button className="treeadd" disabled={!last} onClick={() => quiz(last, true)}>
                  <FileQuestion size={14} /> Chapter assessment
                </button>
              </div>
            );
          })}

          <button className="addchapter" onClick={addChapter}>
            <Plus size={16} /> Add chapter
          </button>
        </aside>

        <main className="buildereditor">
          {!sel ? (
            <div className="builderempty">
              <Layers size={40} />
              <h2>{cs.length ? 'Continue building your course' : 'Create your first chapter'}</h2>
              <p>
                {cs.length
                  ? 'Select a chapter to edit it or add a subtopic.'
                  : 'Group lessons into chapters and subtopics. You can add videos and assessments as you go.'}
              </p>
              <button className="btn" onClick={addChapter}>
                <Plus size={16} /> {cs.length ? 'Add chapter' : 'Create chapter'}
              </button>
            </div>
          ) : sel.kind === 'chapter' || sel.kind === 'subtopic' ? (
            <form
              key={sel.id}
              onSubmit={async (e) => {
                e.preventDefault();
                const table = sel.kind === 'chapter' ? 'chapters' : 'subtopics';
                if (await mutate(() => save(table, { ...sel.record, title: text.trim() }))) {
                  setSel(null);
                }
              }}
            >
              <div className="kicker">{sel.kind.toUpperCase()} SETTINGS</div>
              <h2>{sel.kind === 'chapter' ? 'Edit chapter' : 'Edit subtopic'}</h2>
              <label className="field">
                <span>Title</span>
                <input required value={text} onChange={(e) => setText(e.target.value)} />
              </label>
              <button className="btn" disabled={!text.trim()}>
                <Check size={16} /> Save changes
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={async () => {
                  const table = sel.kind === 'chapter' ? 'chapters' : 'subtopics';
                  const hasChildren =
                    table === 'chapters'
                      ? ts.some((t) => t.chapter_id === sel.id)
                      : lessons.some((l) => l.subtopic_id === sel.id);

                  if (hasChildren) {
                    await showAlert({
                      title: 'Cannot delete item',
                      message: 'Move or remove child content first.',
                      tone: 'warning',
                    });
                    return;
                  }

                  const confirmed = await askConfirm({
                    title: 'Delete empty item?',
                    message: 'Remove this empty item from the curriculum?',
                    confirmLabel: 'Delete',
                    tone: 'danger',
                  });

                  if (confirmed && (await mutate(() => remove(table, { id: sel.id })))) {
                    setSel(null);
                  }
                }}
              >
                <Trash2 size={15} /> Delete empty item
              </button>
            </form>
          ) : sel.kind === 'lesson' ? (
            <>
              <LessonForm
                key={sel.id + '-' + (lessons.some((l) => l.id === sel.id) ? 'saved' : 'new')}
                lesson={{
                  ...chosen,
                  persisted: lessons.some((l) => l.id === sel.id) || !!chosen.persisted,
                }}
                topics={ts}
                onCancel={() => setSel(null)}
                onSave={async (l) => {
                  const { persisted, ...payload } = l;
                  if (await mutate(() => save('lessons', payload))) {
                    setSel({
                      kind: 'lesson',
                      id: payload.id,
                      record: { ...payload, persisted: true },
                    });
                  }
                }}
              />
              {lessons.some((l) => l.id === sel.id) && (
                <div className="actions">
                  <button className="btn secondary" onClick={() => quiz(chosen)}>
                    <FileQuestion size={16} /> Add / edit assessment
                  </button>
                  <button
                    className="btn secondary"
                    onClick={async () => {
                      const confirmed = await askConfirm({
                        title: 'Delete lesson?',
                        message: 'Delete this lesson and any associated assessment?',
                        confirmLabel: 'Delete lesson',
                        tone: 'danger',
                      });
                      if (confirmed && (await mutate(() => remove('lessons', { id: chosen.id })))) {
                        setSel(null);
                      }
                    }}
                  >
                    Delete lesson
                  </button>
                </div>
              )}
            </>
          ) : (
            <QuizForm
              key={sel.id}
              assessment={chosen}
              onCancel={() => setSel(null)}
              onSave={async (a) => {
                if (await mutate(() => save('assessments', a))) {
                  setSel(null);
                }
              }}
              onDelete={async () => {
                const confirmed = await askConfirm({
                  title: 'Remove assessment?',
                  message: 'Delete this assessment from the lesson?',
                  confirmLabel: 'Remove',
                  tone: 'danger',
                });
                if (confirmed && (await mutate(() => remove('assessments', { id: sel.id })))) {
                  setSel(null);
                }
              }}
            />
          )}
        </main>

        <aside className="builderproperties">
          <div className="kicker">COURSE SETTINGS</div>
          <h3>Learning rules</h3>
          <p>
            <Check size={16} /> Sequential progression
          </p>
          <p>
            <Check size={16} /> Mandatory assessments
          </p>
          <p>
            <ShieldCheck size={16} />{' '}
            {demo ? 'Demo · links not protected' : 'Frame.io inline playback · enrollment checked'}
          </p>
          <hr />
          <h3>Publishing</h3>
          <p className="muted">
            {course.published ? 'Visible in course library' : 'Draft · not publicly listed'}
          </p>
          <hr />
          <h3>Quick guide</h3>
          <p className="muted">
            Add chapters and subtopics, add MEGA or Frame.io videos, then insert assessments after
            any saved lesson. Chapter assessment is attached to the final lesson.
          </p>
        </aside>
      </div>
    </section>
  );
}
