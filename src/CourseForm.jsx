import React, { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, Globe, Lock } from "lucide-react";
import "./course-form.css";
import { askConfirm } from "./components/ConfirmDialog";

export default function CourseForm({
  courseDirty,
  course,
  courses,
  Cover,
  onSave,
  onCancel,
}) {
  const [draft, setDraft] = useState(course);
  const [price, setPrice] = useState(String(course.price / 100));
  const [busy, setBusy] = useState(false);
  const [broken, setBroken] = useState("");
  const [error, setError] = useState("");
  const dirty = draft !== course || price !== String(course.price / 100);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    courseDirty.current = true;
    window.addEventListener("beforeunload", warn);
    return () => {
      courseDirty.current = false;
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty, courseDirty]);
  async function cancel() {
    if (!dirty) return onCancel();
    const ok = await askConfirm({
      title: "Discard unsaved changes?",
      message: "Your unsaved course changes will be lost if you leave now.",
      confirmLabel: "Discard",
      tone: "warning",
    });
    if (ok) onCancel();
  }
  const update = (key, value) =>
    setDraft((prev) => ({ ...prev, [key]: value }));
  const bind = (key) => ({
    name: key,
    value: draft[key] ?? "",
    onChange: (e) => {
      e.target.setCustomValidity("");
      update(key, e.target.value);
    },
  });
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const record = {
      ...draft,
      price: Math.round(Number(price) * 100),
      cover: draft.cover?.trim() || "",
    };
    for (const key of ["title", "category", "instructor", "description"]) {
      record[key] = draft[key].trim();
      if (!record[key]) {
        const input = e.currentTarget.elements.namedItem(key);
        input.setCustomValidity("Enter text for this field.");
        input.reportValidity();
        return;
      }
    }
    setBusy(true);
    setError("");
    try {
      if (!(await onSave(record)))
        setError(
          "Could not save this course. Your changes are still here. Try again.",
        );
    } finally {
      setBusy(false);
    }
  }
  const cover = draft.cover?.trim();
  const failed = cover && broken === cover;
  const published = draft.published;
  return (
    <form className="course-compose" onSubmit={submit}>
      <button
        type="button"
        className="textbutton"
        disabled={busy}
        onClick={cancel}
      >
        <ArrowLeft size={16} /> Back to courses
      </button>
      <header>
        <h1>{course.id ? "Edit course" : "Create course"}</h1>
        <p>Set up the course listing, then build your curriculum.</p>
      </header>
      <fieldset disabled={busy}>
        <div className="compose-grid">
          <section className="card compose-details">
            <h2>Course details</h2>
            <label className="field">
              Course title
              <input
                {...bind("title")}
                required
                placeholder="e.g. 3D printing fundamentals"
              />
            </label>
            <div className="compose-pair">
              <label className="field">
                Category
                <input
                  {...bind("category")}
                  required
                  list="course-categories"
                />
              </label>
              <datalist id="course-categories">
                {[
                  ...new Set(courses.map((c) => c.category).filter(Boolean)),
                ].map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
              <label className="field">
                Instructor
                <input {...bind("instructor")} required />
              </label>
            </div>
            <label className="field">
              Description
              <textarea
                {...bind("description")}
                required
                rows={4}
                placeholder="What will students learn to do?"
              />
            </label>
            <label className="field">
              Cover image URL (optional)
              <input
                {...bind("cover")}
                type="url"
                pattern="https?://.+"
                title="Use an HTTP or HTTPS image URL"
                placeholder="https://…"
              />
            </label>
            {failed && (
              <small role="alert">
                Image unavailable. Check the URL or clear it to use the default
                cover.
              </small>
            )}
            <label className="field">
              Price (₹)
              <input
                name="price"
                required
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
              <small>Enter 0 for a free course.</small>
            </label>
          </section>
          <aside>
            <section className="card compose-preview">
              <h2>
                <Eye size={17} /> Course preview
              </h2>
              <div
                onErrorCapture={(e) => {
                  if (e.target.tagName === "IMG") setBroken(cover);
                }}
              >
                <Cover
                  course={{
                    ...draft,
                    category: draft.category || "Course",
                    cover: !failed && /^https?:\/\//i.test(cover) ? cover : "",
                  }}
                />
              </div>
              <div className="compose-copy">
                <span className="kicker">{draft.category || "Category"}</span>
                <h3>{draft.title.trim() || "Your course title"}</h3>
                <p>{draft.instructor}</p>
                <strong>
                  {Number(price) > 0
                    ? Number(price).toLocaleString("en-IN", {
                        style: "currency",
                        currency: "INR",
                        minimumFractionDigits: Number(price) % 1 ? 2 : 0,
                      })
                    : "Free"}
                </strong>
              </div>
            </section>
            <label className="card compose-status">
              {published ? <Globe size={18} /> : <Lock size={18} />}
              <span>
                <b>{published ? "Published" : "Draft"}</b>
                <small>
                  {published
                    ? "Visible in the library after saving."
                    : "Only admins can see this course."}
                </small>
              </span>
              <input
                type="checkbox"
                role="switch"
                aria-label="Publish course"
                checked={published}
                onChange={(e) => update("published", e.target.checked)}
              />
            </label>
          </aside>
        </div>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button className="btn secondary" type="button" onClick={cancel}>
            Cancel
          </button>
          <button className="btn" type="submit">
            {busy
              ? "Saving…"
              : published
                ? "Save and publish"
                : course.id
                  ? "Save changes"
                  : "Save draft"}{" "}
            <ArrowRight size={16} />
          </button>
        </footer>
      </fieldset>
    </form>
  );
}
