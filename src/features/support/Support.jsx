import { createPortal } from "react-dom";
import React, { useState, useEffect, useRef } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Headphones,
  ImagePlus,
  Inbox,
  Loader2,
  Lock,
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
          <div className="help-compose-row">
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
              <div className="help-select-wrap">
                <select name="topic" required defaultValue="">
                  <option value="" disabled>
                    Choose a category
                  </option>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </div>
            </label>
          </div>
        )}
        <label>
          {ticket ? "Your reply" : "What happened?"}
          <textarea
            name="content"
            required
            maxLength={4000}
            rows={ticket ? 3 : 5}
            placeholder={
              ticket
                ? "Write a reply…"
                : "Tell us what you tried and what went wrong. Include any error message."
            }
          />
        </label>
        <div className="help-privacy">
          <Lock size={13} aria-hidden="true" />
          <span>
            Hide passwords, payment details and other sensitive information.
          </span>
        </div>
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
            <div className="help-file-meta">
              <img src={photo(image)} alt="Screenshot preview" />
              <div>
                <strong>Screenshot attached</strong>
                <small>Ready to send with your message</small>
              </div>
            </div>
            <button
              type="button"
              className="help-file-remove"
              onClick={() => setImage(null)}
            >
              <X size={15} /> Remove
            </button>
          </div>
        )}
        {error && (
          <div className="help-alert" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <div className="help-compose-footer">
          <div className="help-actions">
            <button
              type="button"
              className="btn secondary"
              onClick={() => input.current.click()}
            >
              <ImagePlus size={16} />
              {reading
                ? "Preparing…"
                : image
                  ? "Replace screenshot"
                  : "Add screenshot"}
            </button>
            <button className="btn" type="submit">
              <Send size={15} />
              {busy ? "Sending…" : ticket ? "Send reply" : "Submit ticket"}
            </button>
          </div>
          <small className="help-hint">
            Optional screenshot · PNG, JPG or WebP up to 10 MB
          </small>
        </div>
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
        type="button"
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
          type="button"
          aria-label="Close screenshot"
          onClick={() => dialog.current.close()}
        >
          <X size={18} />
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
          <span className="support-top-icon" aria-hidden="true">
            <Headphones size={18} />
          </span>
          <div className="support-top-title">
            <strong>Learner support</strong>
          </div>
          <button type="button" aria-label="Close support" onClick={dismiss}>
            <X size={19} />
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
    [busy, setBusy] = useState(false),
    [refreshing, setRefreshing] = useState(false);
  const [refresh, reload] = React.useReducer((v) => v + 1, 0);
  const tick = useRef(0);
  const active = rows?.find((t) => t.id === view);
  const isThread = view !== "list" && view !== "new";

  useEffect(() => {
    if (!visible) return;
    let live = true;
    async function load() {
      const seq = ++tick.current;
      setRefreshing(true);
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
      } finally {
        if (live && tick.current === seq) setRefreshing(false);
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

  const counts = rows
    ? statuses.reduce(
        (acc, s) => ({ ...acc, [s]: rows.filter((t) => t.status === s).length }),
        { All: rows.length },
      )
    : null;

  const hasActiveFilters = filter !== "All" || query.trim().length > 0;

  return (
    <section className="helpdesk" ref={root}>
      <header>
        <div>
          {view !== "list" && (
            <button
              type="button"
              className="help-back"
              disabled={busy}
              onClick={() => go("list")}
            >
              <ArrowLeft size={15} /> All tickets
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
          {view === "new" ? (
            <p>Describe your issue and follow the conversation here.</p>
          ) : isThread ? (
            active && (
              <p className="help-thread-meta">
                <span className="help-ticket-id">{number(active.id)}</span>
                <span aria-hidden="true">·</span>
                <span>{active.category}</span>
                {admin && active.requester && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{active.requester}</span>
                  </>
                )}
                {admin && active.email && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{active.email}</span>
                  </>
                )}
              </p>
            )
          ) : (
            <p>
              {admin
                ? "Review requests and reply to learners."
                : "Ask the support team for help and track replies here."}
            </p>
          )}
        </div>
        {view !== "new" && (
          <div className="help-controls">
            <button
              type="button"
              className="btn secondary"
              aria-label="Refresh tickets"
              title="Refresh tickets"
              disabled={busy || refreshing}
              onClick={reload}
            >
              <RefreshCw
                size={16}
                className={refreshing ? "help-spin" : undefined}
              />
            </button>
            {!admin && !isThread && (
              <button type="button" className="btn" onClick={() => go("new")}>
                <Plus size={17} />
                New ticket
              </button>
            )}
            {active &&
              (admin ? (
                <div className="help-select-wrap">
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
                  <ChevronDown size={16} aria-hidden="true" />
                </div>
              ) : (
                <Status value={active.status} />
              ))}
          </div>
        )}
      </header>

      {error && (
        <div className="help-alert" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {view === "new" ? (
        <div className="card help-new">
          <Composer submit={save} busy={busy} />
        </div>
      ) : view === "list" ? (
        <>
          {rows && rows.length > 0 && (
            <div className="help-filters">
              <label className="help-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search tickets"
                  placeholder={
                    admin ? "Search tickets or learners" : "Search tickets"
                  }
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="help-search-clear"
                    aria-label="Clear search"
                    onClick={() => setQuery("")}
                  >
                    <X size={14} />
                  </button>
                )}
              </label>
              <div className="help-select-wrap">
                <select
                  aria-label="Filter by status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  {["All", ...statuses].map((s) => (
                    <option key={s} value={s}>
                      {s === "All" ? "All statuses" : s}
                      {counts && counts[s] > 0 ? ` (${counts[s]})` : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </div>
            </div>
          )}

          <div className="card help-list">
            {!rows ? (
              !error && (
                <div className="help-loading" role="status">
                  <Loader2 size={20} className="help-spin" aria-hidden="true" />
                  <span>Loading tickets…</span>
                </div>
              )
            ) : filtered.length ? (
              filtered.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  className="help-ticket-row"
                  onClick={() => go(t.id)}
                >
                  <div className="help-ticket-main">
                    <small className="help-ticket-sub">
                      <span className="help-ticket-id">{number(t.id)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{t.category}</span>
                    </small>
                    <strong>{t.subject}</strong>
                    {admin && (
                      <small>
                        {t.requester} · {t.email}
                      </small>
                    )}
                  </div>
                  <Status value={t.status} />
                  <time dateTime={t.updated_at}>{stamp(t.updated_at)}</time>
                  <ChevronRight
                    size={17}
                    className="help-chevron"
                    aria-hidden="true"
                  />
                </button>
              ))
            ) : (
              <div className="help-empty">
                <span className="help-empty-icon" aria-hidden="true">
                  {rows.length ? (
                    <Search size={24} />
                  ) : admin ? (
                    <Inbox size={24} />
                  ) : (
                    <Headphones size={24} />
                  )}
                </span>
                <h2>
                  {rows.length ? "No matching tickets" : "No tickets yet"}
                </h2>
                <p>
                  {rows.length
                    ? "Try a different search term or status filter."
                    : admin
                      ? "New learner requests will appear here."
                      : "Create a ticket for help with a course, payment or anything else."}
                </p>
                {rows.length > 0 && hasActiveFilters && (
                  <button
                    type="button"
                    className="btn secondary help-empty-cta"
                    onClick={() => {
                      setQuery("");
                      setFilter("All");
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      ) : active && thread ? (
        <div className="card help-thread">
          {thread.map((m) => (
            <article key={m.id} className={m.staff ? "staff" : ""}>
              <div className="help-msg-head">
                <div className="help-msg-author">
                  <b>
                    {m.staff
                      ? "Support team"
                      : admin
                        ? active.requester
                        : "You"}
                  </b>
                  {m.staff && <span className="help-staff-badge">Staff</span>}
                </div>
                <time dateTime={m.created_at}>{stamp(m.created_at)}</time>
              </div>
              <p>{m.body}</p>
              {m.has_image && <Attachment id={m.id} />}
            </article>
          ))}
          {active.status === "Resolved" && (
            <div className="help-note">
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>This ticket is resolved. Send a reply to reopen it.</span>
            </div>
          )}
          <Composer key={active.id} ticket={active} submit={save} busy={busy} />
        </div>
      ) : (
        !error && (
          <div className="card help-loading" role="status">
            <Loader2 size={20} className="help-spin" aria-hidden="true" />
            <span>Loading conversation…</span>
          </div>
        )
      )}
    </section>
  );
}

function Status({ value }) {
  return (
    <span className={"help-status s" + statuses.indexOf(value)}>{value}</span>
  );
}
