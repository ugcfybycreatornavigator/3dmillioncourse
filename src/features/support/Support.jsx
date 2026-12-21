import { createPortal } from "react-dom";
import React, { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Headphones,
  ImagePlus,
  Inbox,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  X,
} from "lucide-react";
import {
  categories,
  statuses,
  tickets,
  messages,
  send,
  screenshot,
  changeStatus,
  prepareImage,
} from "./api";
import "./support.css";

const stamp = (value) =>
  new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const number = (id) => "#" + id.slice(0, 8).toUpperCase();
const photo = (data) => "data:image/jpeg;base64," + data;

function Composer({ ticket, submit, busy }) {
  const [image, setImage] = useState(null),
    [error, setError] = useState(""),
    [reading, setReading] = useState(false);
  const input = useRef();
  async function attach(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setReading(true);
    setError("");
    try {
      setImage(await prepareImage(file));
    } catch (err) {
      setError(
        err.name === "Error"
          ? err.message
          : "Could not read this image. Try a different screenshot.",
      );
    } finally {
      setReading(false);
    }
  }
  async function post(e) {
    e.preventDefault();
    if (busy || reading) return;
    const form = e.currentTarget;
    const args = {
      content: form.elements.content.value.trim(),
      image_data: image,
    };
    if (ticket) args.ticket = ticket.id;
    else {
      args.title = form.elements.subject.value.trim();
      args.topic = form.elements.topic.value;
    }
    if (!args.content || (!ticket && !args.title))
      return setError("Fill in all required fields with text.");
    setError("");
    if (await submit(args)) {
      form.reset();
      setImage(null);
    }
  }
  return (
    <form className="help-compose" onSubmit={post}>
      <fieldset disabled={busy || reading}>
        {!ticket && (
          <>
            <label>
              Subject
              <input
                name="subject"
                required
                maxLength={140}
                placeholder="A short summary of the issue"
              />
            </label>
            <label>
              Category
              <select name="topic" required defaultValue="">
                <option value="" disabled>
                  Choose a category
                </option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </>
        )}
        <label>
          {ticket ? "Your reply" : "What happened?"}
          <textarea
            name="content"
            required
            maxLength={4000}
            rows={ticket ? 3 : 6}
            placeholder={
              ticket
                ? "Write a reply…"
                : "Tell us what you tried and what went wrong. Include any error message."
            }
          />
        </label>
        <small>
          Hide passwords, payment details and other sensitive information.
        </small>
        <input
          hidden
          type="file"
          ref={input}
          accept="image/png,image/jpeg,image/webp"
          onChange={attach}
          aria-label="Screenshot"
        />
        {image && (
          <div className="help-file">
            <img src={photo(image)} alt="Screenshot preview" />
            <button type="button" onClick={() => setImage(null)}>
              <X size={16} /> Remove
            </button>
          </div>
        )}
        {error && <div role="alert">{error}</div>}
        <div className="help-actions">
          <button
            type="button"
            className="btn secondary"
            onClick={() => input.current.click()}
          >
            <ImagePlus size={17} />
            {reading
              ? "Preparing…"
              : image
                ? "Replace screenshot"
                : "Add screenshot"}
          </button>
          <button className="btn" type="submit">
            <Send size={16} />
            {busy ? "Sending…" : ticket ? "Send reply" : "Submit ticket"}
          </button>
        </div>
        <small>Optional screenshot · PNG, JPG or WebP up to 10 MB</small>
      </fieldset>
    </form>
  );
}

function Attachment({ id }) {
  const [data, setData] = useState(""),
    [state, setState] = useState("");
  const dialog = useRef();
  async function open() {
    setState("loading");
    try {
      const image = data || (await screenshot(id));
      if (!image) throw Error();
      setData(image);
      setState("");
      dialog.current.showModal();
    } catch {
      setState("error");
    }
  }
  return (
    <>
      <button
        className="help-attach"
        disabled={state === "loading"}
        onClick={open}
      >
        <Paperclip size={15} />
        {state === "loading"
          ? "Loading…"
          : state === "error"
            ? "Retry screenshot"
            : "View screenshot"}
      </button>
      <dialog
        ref={dialog}
        aria-label="Screenshot"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <button
          aria-label="Close screenshot"
          onClick={() => dialog.current.close()}
        >
          <X />
        </button>
        {data && <img src={photo(data)} alt="Ticket screenshot" />}
      </dialog>
    </>
  );
}

export function SupportPopup({ open, dismiss, user, profile }) {
  const dialog = useRef(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const el = dialog.current;
    if (!open) {
      el.close();
      return;
    }
    setMounted(true);
    el.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      el.close();
    };
  }, [open]);
  return createPortal(
    <dialog
      className="support-popup"
      ref={dialog}
      aria-label="Learner support"
      onCancel={(event) => {
        if (event.target === dialog.current) {
          event.preventDefault();
          dismiss();
        }
      }}
      onClick={(event) => {
        if (event.target === dialog.current) dismiss();
      }}
    >
      <div className="support-window">
        <div className="support-top">
          <span>
            <Headphones size={19} />
          </span>{" "}
          Learner support
          <button type="button" aria-label="Close support" onClick={dismiss}>
            <X size={20} />
          </button>
        </div>
        <div className="support-body">
          {mounted && <Support user={user} profile={profile} visible={open} />}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

export default function Support({
  user,
  profile,
  admin = false,
  visible = true,
}) {
  const root = useRef(null);
  const [rows, setRows] = useState(null),
    [thread, setThread] = useState(null),
    [view, setView] = useState("list");
  const [filter, setFilter] = useState("All"),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [refresh, reload] = React.useReducer((v) => v + 1, 0);
  const tick = useRef(0);
  const active = rows?.find((t) => t.id === view);
  const isThread = view !== "list" && view !== "new";
  useEffect(() => {
    if (!visible) return;
    let live = true;
    async function load() {
      const seq = ++tick.current;
      try {
        const [list, items] = await Promise.all([
          tickets(user, admin),
          isThread ? messages(view) : null,
        ]);
        if (live && tick.current === seq) {
          setRows(list);
          setThread(items);
          if (isThread && !list.some((t) => t.id === view)) setView("list");
          setError((prev) => (prev.startsWith("Could not load") ? "" : prev));
        }
      } catch {
        if (live && tick.current === seq)
          setError("Could not load tickets. Refresh to try again.");
      }
    }
    load();
    const timer = setInterval(() => {
      if (!document.hidden && view !== "new") load();
    }, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [view, refresh, user.id, admin, visible]);
  function go(next) {
    setThread(null);
    setError("");
    setView(next);
    if (admin) window.scrollTo(0, 0);
    else root.current?.parentElement?.scrollTo(0, 0);
  }
  async function save(args) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      const id = await send(user, profile, args);
      if (view === "new") {
        setQuery("");
        setFilter("All");
        go(id);
      } else reload();
      return true;
    } catch {
      setError(
        "Message could not be sent. Check your connection and try again.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function update(status) {
    setBusy(true);
    setError("");
    try {
      await changeStatus(active, status);
      reload();
    } catch {
      setError("Could not change status. Refresh the ticket and try again.");
    } finally {
      setBusy(false);
    }
  }
  const filtered = rows?.filter(
    (t) =>
      (filter === "All" || t.status === filter) &&
      [t.subject, t.category, number(t.id), t.requester, t.email]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <section className="helpdesk" ref={root}>
      <header>
        <div>
          {view !== "list" && (
            <button
              className="help-back"
              disabled={busy}
              onClick={() => go("list")}
            >
              <ArrowLeft size={16} /> All tickets
            </button>
          )}
          <h1>
            {view === "new"
              ? "New ticket"
              : isThread
                ? active?.subject || "Ticket"
                : admin
                  ? "Support inbox"
                  : "My tickets"}
          </h1>
          <p>
            {view === "new"
              ? "Describe your issue and follow the conversation here."
              : isThread
                ? active &&
                  [
                    number(active.id),
                    active.category,
                    admin && active.requester,
                    admin && active.email,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : admin
                  ? "Review requests and reply to learners."
                  : "Ask the support team for help and track replies here."}
          </p>
        </div>
        {view !== "new" && (
          <div className="help-controls">
            <button
              className="btn secondary"
              aria-label="Refresh tickets"
              disabled={busy}
              onClick={reload}
            >
              <RefreshCw size={17} />
            </button>
            {!admin && !isThread && (
              <button className="btn" onClick={() => go("new")}>
                <Plus size={18} />
                New ticket
              </button>
            )}
            {active &&
              (admin ? (
                <select
                  aria-label="Ticket status"
                  disabled={busy}
                  value={active.status}
                  onChange={(e) => update(e.target.value)}
                >
                  {statuses.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              ) : (
                <Status value={active.status} />
              ))}
          </div>
        )}
      </header>
      {error && <div role="alert">{error}</div>}
      {view === "new" ? (
        <div className="card help-new">
          <Composer submit={save} busy={busy} />
        </div>
      ) : view === "list" ? (
        <>
          <div className="help-filters">
            <label>
              <Search size={17} />
              <input
                type="search"
                aria-label="Search tickets"
                placeholder={
                  admin ? "Search tickets or learners" : "Search tickets"
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              aria-label="Filter by status"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              {["All", ...statuses].map((s) => (
                <option key={s} value={s}>
                  {s === "All" ? "All statuses" : s}
                </option>
              ))}
            </select>
          </div>
          <div className="card help-list">
            {!rows ? (
              !error && <p role="status">Loading tickets…</p>
            ) : filtered.length ? (
              filtered.map((t) => (
                <button key={t.id} onClick={() => go(t.id)}>
                  <div>
                    <small>
                      {number(t.id)} · {t.category}
                    </small>
                    <strong>{t.subject}</strong>
                    {admin && (
                      <small>
                        {t.requester} · {t.email}
                      </small>
                    )}
                  </div>
                  <Status value={t.status} />
                  <time>{stamp(t.updated_at)}</time>
                  <ChevronRight size={17} />
                </button>
              ))
            ) : (
              <div className="help-empty">
                <span>
                  {admin ? <Inbox size={26} /> : <Headphones size={26} />}
                </span>
                <h2>
                  {rows.length ? "No matching tickets" : "No tickets yet"}
                </h2>
                <p>
                  {rows.length
                    ? "Try a different search or status."
                    : admin
                      ? "New learner requests will appear here."
                      : "Create a ticket for help with a course, payment or anything else."}
                </p>
              </div>
            )}
          </div>
        </>
      ) : active && thread ? (
        <div className="card help-thread">
          {thread.map((m) => (
            <article key={m.id} className={m.staff ? "staff" : ""}>
              <div>
                <b>
                  {m.staff ? "Support team" : admin ? active.requester : "You"}
                </b>
                <time>{stamp(m.created_at)}</time>
              </div>
              <p>{m.body}</p>
              {m.has_image && <Attachment id={m.id} />}
            </article>
          ))}
          {active.status === "Resolved" && (
            <p className="help-note">
              This ticket is resolved. Send a reply to reopen it.
            </p>
          )}
          <Composer key={active.id} ticket={active} submit={save} busy={busy} />
        </div>
      ) : (
        !error && <p role="status">Loading conversation…</p>
      )}
    </section>
  );
}
function Status({ value }) {
  return (
    <span className={"help-status s" + statuses.indexOf(value)}>{value}</span>
  );
}
