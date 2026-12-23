import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  Box,
  Clock,
  Compass,
  Headphones,
  LayoutDashboard,
  Loader2,
  Megaphone,
  Play,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { list } from "../../lib";
import { orderedLessons } from "../../hierarchy";
import { LAUNCH_NAV, TOOL_NAV } from "../lab/Lab";
import "./universal-search.css";

const TABS = [
  { id: "all", label: "All" },
  { id: "class", label: "Classes" },
  { id: "lesson", label: "Lessons" },
  { id: "tool", label: "Tools" },
  { id: "page", label: "Pages" },
];

const TYPE_LABEL = {
  class: "Class",
  lesson: "Lesson",
  tool: "Tool",
  page: "Page",
};

const RECENT_KEY = "cf-recent-searches-v1";

function readRecent() {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(raw) ? raw.slice(0, 4) : [];
  } catch {
    return [];
  }
}

function writeRecent(items) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(items.slice(0, 4)));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

const STATIC_PAGES = [
  {
    id: "page-overview",
    type: "page",
    title: "Overview",
    subtitle: "Learning summary & next steps",
    keywords: "home dashboard progress stats",
    to: "/app",
    icon: LayoutDashboard,
  },
  {
    id: "page-learning",
    type: "page",
    title: "My learning",
    subtitle: "All enrolled classes and progress",
    keywords: "courses classes library enrolled videos",
    to: "/app/learning",
    icon: BookOpen,
  },
  {
    id: "page-community",
    type: "page",
    title: "Community",
    subtitle: "Discussions, questions & wins",
    keywords: "forum posts peers chat discussion",
    to: "/app/community",
    icon: Users,
  },
  {
    id: "page-announcements",
    type: "page",
    title: "Announcements",
    subtitle: "Updates from the academy team",
    keywords: "news updates notices",
    to: "/app/announcements",
    icon: Megaphone,
  },
  {
    id: "page-tools",
    type: "page",
    title: "3D Tools overview",
    subtitle: "Calculators, diagnostics & 3D utilities",
    keywords: "tools utilities stl print",
    to: "/app/tools",
    icon: Box,
  },
  {
    id: "page-launchpad",
    type: "page",
    title: "Business Launchpad",
    subtitle: "Setup, checklist, pricing & planning",
    keywords: "business launchpad startup plan pricing",
    to: "/app/launchpad",
    icon: Rocket,
  },
  {
    id: "page-support",
    type: "page",
    title: "Learner support",
    subtitle: "Open or track a support ticket",
    keywords: "help ticket issue contact support raise",
    action: "support",
    icon: Headphones,
  },
  {
    id: "page-account",
    type: "page",
    title: "Account & settings",
    subtitle: "Profile, password & active devices",
    keywords: "profile password email devices settings",
    to: "/app/account",
    icon: Settings,
  },
];

const STATIC_TOOLS = [
  {
    id: "tool-bento-builder",
    type: "tool",
    title: "Bento Builder",
    subtitle: "Custom 3D organizer & tray CAD designer",
    keywords: "bento tray box organizer cad stl 3mf grid",
    to: "/app/tools/bento-builder",
    icon: Box,
  },
  ...TOOL_NAV.map((t) => ({
    id: `tool-${t.id}`,
    type: "tool",
    title: t.name,
    subtitle: t.description || "3D printing & studio tool",
    keywords: `${t.name} ${t.description || ""} 3d tool`,
    to: `/app/tools/${t.id}`,
    icon: t.icon || Box,
  })),
  ...LAUNCH_NAV.map((t) => ({
    id: `launch-${t.id}`,
    type: "tool",
    title: t.name,
    subtitle: t.description || "Business Launchpad module",
    keywords: `${t.name} ${t.description || ""} business launchpad`,
    to: `/app/launchpad/${t.id}`,
    icon: t.icon || Rocket,
  })),
];

function scoreItem(item, tokens) {
  if (!tokens.length) return 1;
  const title = item.title.toLowerCase();
  const sub = (item.subtitle || "").toLowerCase();
  const extra = (item.keywords || "").toLowerCase();
  const haystack = `${title} ${sub} ${extra}`;

  for (const tok of tokens) {
    if (!haystack.includes(tok)) return 0;
  }

  let score = 10;
  const joined = tokens.join(" ");
  if (title === joined) score += 100;
  else if (title.startsWith(joined)) score += 60;
  else if (title.includes(joined)) score += 40;
  for (const tok of tokens) {
    if (title.includes(tok)) score += 15;
    else if (sub.includes(tok)) score += 6;
  }
  if (item.enrolled) score += 8;
  return score;
}

function Highlight({ text, query }) {
  const clean = query.trim();
  if (!clean) return text;
  const tokens = clean
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!tokens.length) return text;
  const regex = new RegExp(`(${tokens.join("|")})`, "ig");
  const parts = String(text).split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? <mark key={idx}>{part}</mark> : part,
  );
}

export default function UniversalSearch({ user, admin, onOpenSupport }) {
  const nav = useNavigate();
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const reqSeqRef = useRef(0);

  const [open, setOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentIds, setRecentIds] = useState(() => readRecent());

  const [courseItems, setCourseItems] = useState(null);
  const [loadingIndex, setLoadingIndex] = useState(false);
  const [indexError, setIndexError] = useState(false);

  const isMac =
    typeof navigator !== "undefined" &&
    /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

  async function loadCatalog(force = false) {
    if (loadingIndex || (courseItems !== null && !force)) return;
    const seq = ++reqSeqRef.current;
    setLoadingIndex(true);
    setIndexError(false);
    try {
      const [enrollments, courses, lessons, chapters, subtopics] =
        await Promise.all([
          list("enrollments", { user_id: user.id }),
          list("courses"),
          list("lessons"),
          list("chapters"),
          list("subtopics"),
        ]);

      if (reqSeqRef.current !== seq) return;

      const enrolledIds = new Set(enrollments.map((e) => e.course_id));
      const items = [];

      for (const c of courses) {
        const isEnrolled = admin || enrolledIds.has(c.id);
        if (!isEnrolled && !c.published) continue;
        items.push({
          id: `course-${c.id}`,
          type: "class",
          enrolled: isEnrolled,
          title: c.title,
          subtitle: isEnrolled
            ? [c.category, "Enrolled class"].filter(Boolean).join(" · ")
            : [c.category, "Explore course"].filter(Boolean).join(" · "),
          keywords: `${c.description || ""} ${c.category || ""} ${c.instructor || ""} class course`,
          to: isEnrolled ? `/app/learn/${c.id}` : `/course/${c.id}`,
          badge: isEnrolled ? "Enrolled" : "Explore",
          icon: isEnrolled ? BookOpen : Compass,
        });

        if (isEnrolled) {
          const cChapters = chapters.filter((ch) => ch.course_id === c.id);
          const cSubtopics = subtopics.filter((st) =>
            cChapters.some((ch) => ch.id === st.chapter_id),
          );
          const cLessons = orderedLessons(
            lessons.filter((l) => l.course_id === c.id),
            cChapters,
            cSubtopics,
          );
          for (const l of cLessons) {
            const sub = cSubtopics.find((st) => st.id === l.subtopic_id);
            const ch = cChapters.find(
              (x) => x.id === (sub?.chapter_id || l.chapter_id),
            );
            items.push({
              id: `lesson-${l.id}`,
              type: "lesson",
              enrolled: true,
              title: l.title,
              subtitle: [
                c.title,
                ch?.title,
                l.duration ? `${l.duration} min` : "",
              ]
                .filter(Boolean)
                .join(" · "),
              keywords: `${l.description || ""} ${c.title} ${ch?.title || ""} ${sub?.title || ""} lesson video`,
              to: `/app/learn/${c.id}?lesson=${l.id}`,
              icon: Play,
            });
          }
        }
      }

      if (admin) {
        items.push({
          id: "page-admin",
          type: "page",
          title: "Admin studio",
          subtitle: "Manage courses, learners & support",
          keywords: "admin studio dashboard settings",
          to: "/admin",
          icon: ShieldCheck,
        });
      }

      setCourseItems(items);
    } catch {
      if (reqSeqRef.current === seq) setIndexError(true);
    } finally {
      if (reqSeqRef.current === seq) setLoadingIndex(false);
    }
  }

  useEffect(() => {
    reqSeqRef.current += 1;
    setCourseItems(null);
  }, [user.id, admin]);

  // Global Cmd/Ctrl + K shortcut
  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMobileExpanded(true);
        setOpen(true);
        loadCatalog();
        requestAnimationFrame(() => {
          inputRef.current?.focus();
          inputRef.current?.select();
        });
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [user.id, admin, courseItems, loadingIndex]);

  // Click outside to close
  useEffect(() => {
    if (!open && !mobileExpanded) return;
    function onPointerDown(e) {
      if (!containerRef.current?.contains(e.target)) {
        setOpen(false);
        setMobileExpanded(false);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, mobileExpanded]);

  const allItems = useMemo(
    () => [...(courseItems || []), ...STATIC_TOOLS, ...STATIC_PAGES],
    [courseItems],
  );

  const tokens = useMemo(
    () => query.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [query],
  );

  const recentItems = useMemo(() => {
    if (tokens.length || !recentIds.length) return [];
    const byId = new Map(allItems.map((i) => [i.id, i]));
    return recentIds.map((id) => byId.get(id)).filter(Boolean);
  }, [allItems, recentIds, tokens.length]);

  const matched = useMemo(() => {
    if (!tokens.length) {
      const recentSet = new Set(recentItems.map((i) => i.id));
      const enrolledClasses = (courseItems || [])
        .filter((i) => i.type === "class" && i.enrolled && !recentSet.has(i.id))
        .slice(0, 3);
      const quickTools = STATIC_TOOLS.filter(
        (t) => !recentSet.has(t.id),
      ).slice(0, 3);
      const quickPages = STATIC_PAGES.filter(
        (p) =>
          ["page-learning", "page-support", "page-community"].includes(p.id) &&
          !recentSet.has(p.id),
      );
      return [...recentItems, ...enrolledClasses, ...quickTools, ...quickPages];
    }

    return allItems
      .map((item) => ({ item, score: scoreItem(item, tokens) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item);
  }, [allItems, courseItems, recentItems, tokens]);

  const tabCounts = useMemo(() => {
    const counts = { all: matched.length, class: 0, lesson: 0, tool: 0, page: 0 };
    for (const item of matched) {
      if (counts[item.type] !== undefined) counts[item.type] += 1;
    }
    return counts;
  }, [matched]);

  const visibleResults = useMemo(() => {
    const rows =
      tab === "all" ? matched : matched.filter((item) => item.type === tab);
    return rows.slice(0, 14);
  }, [matched, tab]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, tab, open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector('[data-active="true"]');
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  function selectItem(item) {
    const nextRecent = [
      item.id,
      ...recentIds.filter((id) => id !== item.id),
    ].slice(0, 4);
    setRecentIds(nextRecent);
    writeRecent(nextRecent);

    setOpen(false);
    setMobileExpanded(false);
    setQuery("");
    inputRef.current?.blur();
    if (item.action === "support") {
      onOpenSupport?.();
      return;
    }
    if (item.to) nav(item.to);
  }

  function handleInputKeyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      setMobileExpanded(false);
      inputRef.current?.blur();
      return;
    }
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) =>
        visibleResults.length ? (i + 1) % visibleResults.length : 0,
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) =>
        visibleResults.length
          ? (i - 1 + visibleResults.length) % visibleResults.length
          : 0,
      );
    } else if (e.key === "Enter" && visibleResults.length > 0) {
      e.preventDefault();
      selectItem(visibleResults[activeIndex] || visibleResults[0]);
    }
  }

  function openSearch() {
    setOpen(true);
    loadCatalog();
  }

  const activeOptionId =
    open && visibleResults[activeIndex]
      ? `usearch-opt-${visibleResults[activeIndex].id}`
      : undefined;

  return (
    <div
      ref={containerRef}
      className={`usearch ${open ? "is-open" : ""} ${mobileExpanded ? "usearch-mobile-open" : ""}`}
    >
      {mobileExpanded && (
        <div
          className="usearch-backdrop"
          aria-hidden="true"
          onClick={() => {
            setMobileExpanded(false);
            setOpen(false);
          }}
        />
      )}

      <button
        type="button"
        className="iconbtn usearch-mobile-trigger"
        aria-label="Open search"
        aria-expanded={mobileExpanded}
        onClick={() => {
          setMobileExpanded(true);
          openSearch();
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
      >
        <Search size={19} />
      </button>

      <div className="usearch-bar">
        <Search size={16} className="usearch-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls="usearch-listbox"
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          aria-label="Search classes, lessons, tools, or keywords"
          placeholder="Search classes, lessons, tools…"
          value={query}
          onFocus={openSearch}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) openSearch();
          }}
          onKeyDown={handleInputKeyDown}
        />
        {query ? (
          <button
            type="button"
            className="usearch-clear"
            aria-label="Clear search"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
          >
            <X size={14} />
          </button>
        ) : (
          <kbd className="usearch-kbd" aria-hidden="true">
            {isMac ? "⌘K" : "Ctrl K"}
          </kbd>
        )}
        {mobileExpanded && (
          <button
            type="button"
            className="usearch-cancel"
            onClick={() => {
              setMobileExpanded(false);
              setOpen(false);
            }}
          >
            Cancel
          </button>
        )}
      </div>

      <div
        className="usearch-panel"
        data-open={open}
        aria-hidden={!open}
        role="region"
        aria-label="Search results"
        onMouseDown={(e) => {
          if (e.target.tagName !== "INPUT") e.preventDefault();
        }}
      >
        <div className="usearch-tabs" role="tablist" aria-label="Filter results">
          {TABS.map((t) => {
            const count = tabCounts[t.id];
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                tabIndex={open ? 0 : -1}
                aria-selected={tab === t.id}
                className={tab === t.id ? "active" : undefined}
                onClick={() => setTab(t.id)}
              >
                <span>{t.label}</span>
                {tokens.length > 0 && count > 0 && (
                  <span className="usearch-tab-count">{count}</span>
                )}
              </button>
            );
          })}
        </div>

        {!tokens.length && (
          <div className="usearch-section-label">
            <span>
              {recentItems.length > 0 ? "Recent & quick jump" : "Quick jump"}
            </span>
            <div className="usearch-section-right">
              {loadingIndex && (
                <span className="usearch-loading-inline">
                  <Loader2 size={13} className="usearch-spin" /> Syncing…
                </span>
              )}
              {recentItems.length > 0 && (
                <button
                  type="button"
                  className="usearch-clear-recent"
                  onClick={() => {
                    setRecentIds([]);
                    writeRecent([]);
                  }}
                >
                  Clear recent
                </button>
              )}
            </div>
          </div>
        )}

        {tokens.length > 0 && loadingIndex && (
          <div className="usearch-section-label">
            <span>Results</span>
            <span className="usearch-loading-inline">
              <Loader2 size={13} className="usearch-spin" /> Searching classes…
            </span>
          </div>
        )}

        {indexError && (
          <div className="usearch-error">
            <span>Could not load classes & lessons.</span>
            <button type="button" onClick={() => loadCatalog(true)}>
              Retry
            </button>
          </div>
        )}

        <div
          ref={listRef}
          id="usearch-listbox"
          role="listbox"
          className="usearch-results"
        >
          {visibleResults.length > 0 ? (
            visibleResults.map((item, idx) => {
              const isRecent = recentItems.some((r) => r.id === item.id);
              const Icon = isRecent ? Clock : item.icon || Search;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  id={`usearch-opt-${item.id}`}
                  type="button"
                  role="option"
                  tabIndex={open ? 0 : -1}
                  aria-selected={isActive}
                  data-active={isActive}
                  className={`usearch-item ${isActive ? "active" : ""}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectItem(item)}
                >
                  <span
                    className={`usearch-item-icon ${isRecent ? "t-recent" : `t-${item.type}`}`}
                  >
                    <Icon size={17} />
                  </span>
                  <span className="usearch-item-copy">
                    <strong>
                      <Highlight text={item.title} query={query} />
                    </strong>
                    {item.subtitle && (
                      <small>
                        <Highlight text={item.subtitle} query={query} />
                      </small>
                    )}
                  </span>
                  <span className={`usearch-badge t-${item.type}`}>
                    {item.badge || TYPE_LABEL[item.type]}
                  </span>
                  <ArrowRight
                    size={14}
                    className="usearch-arrow"
                    aria-hidden="true"
                  />
                </button>
              );
            })
          ) : (
            <div className="usearch-empty">
              <Search size={22} aria-hidden="true" />
              <strong>No matches for "{query.trim()}"</strong>
              <p>
                Try searching a class name, lesson topic, 3D tool, or{" "}
                {tab !== "all" ? (
                  <button type="button" onClick={() => setTab("all")}>
                    search all categories
                  </button>
                ) : (
                  "another keyword"
                )}
                .
              </p>
            </div>
          )}
        </div>

        <div className="usearch-footer">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> Navigate
          </span>
          <span>
            <kbd>↵</kbd> Open
          </span>
          <span>
            <kbd>Esc</kbd> Close
          </span>
        </div>
      </div>
    </div>
  );
}
