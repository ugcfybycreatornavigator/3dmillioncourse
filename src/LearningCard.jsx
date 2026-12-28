import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Play } from 'lucide-react';
import { percent } from './logic';

// Successive contours of a twisted, fluted print.
const contours = Array.from({ length: 55 }, (_, i) => {
  const t = i / 54;
  const radius = 42 - 16 * Math.sin(Math.PI * t) + 5 * t;
  return Array.from({ length: 96 }, (_, j) => {
    const angle = (j * Math.PI) / 48;
    const r = radius * (1 + 0.12 * Math.cos(6 * angle - 8 * t));
    return [
      (80 + r * Math.cos(angle)).toFixed(1),
      (164 - 122 * t + r * 0.32 * Math.sin(angle)).toFixed(1),
    ].join(',');
  }).join(' ');
});

function CourseArtwork({ cover }) {
  const [failed, setFailed] = useState(null);
  return (
    <div className="study-art" aria-hidden="true">
      {cover && failed !== cover ? (
        <img alt="" src={cover} loading="lazy" onError={() => setFailed(cover)} />
      ) : (
        <svg viewBox="0 0 160 206" fill="#252219" stroke="#f5c969" strokeWidth=".86">
          {contours.map((points, i) => (
            <polygon key={i} points={points} strokeOpacity={0.52 + (0.48 * i) / 54} />
          ))}
          <polygon points={contours.at(-1)} fill="#151410" stroke="#ffe7a5" strokeWidth="1.6" />
        </svg>
      )}
    </div>
  );
}

export default function LearningCard({ course, lessons, progress }) {
  const units = lessons.filter((lesson) => lesson.course_id === course.id);
  const total = units.length;
  const done = units.filter((unit) => progress.some((p) => p.lesson_id === unit.id)).length;
  const completion = percent(done, total);
  const complete = total > 0 && done === total;
  const action = !total
    ? 'Open course'
    : complete
      ? 'Review course'
      : done
        ? 'Continue course'
        : 'Start course';
  return (
    <article className="study-card">
      <CourseArtwork cover={course.cover} />
      <div className="study-title">
        {course.category && <span>{course.category}</span>}
        <h3>{course.title}</h3>
      </div>
      <div className="study-actions">
        {total > 0 && (
          <>
            <div className="study-count">
              <span>
                {done} of {total} {total === 1 ? 'lesson' : 'lessons'} complete
              </span>
              <b>
                {complete && <CheckCircle2 size={14} aria-hidden="true" />}
                {completion}%
              </b>
            </div>
            <progress aria-label="Course progress" value={done} max={total} />
          </>
        )}
        <Link to={'/app/learn/' + course.id} aria-label={action + ' — ' + course.title}>
          <Play size={14} fill="currentColor" aria-hidden="true" />
          {action}
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
