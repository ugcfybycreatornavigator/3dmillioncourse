import BrandLogo from '../../BrandLogo';
import { ToolStatus } from '../lab/ToolAccess';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../lib';
import { askConfirm } from '../../components/ConfirmDialog';
import { STARTER_PUBLIC_POSTS } from './starterPosts';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Box,
  Check,
  ChevronDown,
  Heart,
  ImagePlus,
  IndianRupee,
  Layers3,
  LayoutDashboard,
  LockKeyhole,
  LogIn,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Repeat2,
  Search,
  Send,
  Share2,
  Sparkles,
  Trash2,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import './community.css';

const POST_CATEGORIES = ['Discussion', 'Questions', 'Wins'];
const FILTER_TABS = ['All', 'Discussion', 'Questions', 'Wins', 'Reposted'];
const BUCKET = 'community-images';
const MAX_BYTES = 50 * 1024 * 1024;
const MAX_BODY = 5000;
const SIGNED_TTL = 900;
const EMPTY_STARTER_STATE = { likes: [], reposts: [], comments: [] };

function readStarterState(userId) {
  if (!userId) return EMPTY_STARTER_STATE;
  try {
    const raw = localStorage.getItem(`cf-starter-public-v1:${userId}`);
    if (!raw) return EMPTY_STARTER_STATE;
    const parsed = JSON.parse(raw);
    return {
      likes: Array.isArray(parsed?.likes) ? parsed.likes : [],
      reposts: Array.isArray(parsed?.reposts) ? parsed.reposts : [],
      comments: Array.isArray(parsed?.comments) ? parsed.comments : [],
    };
  } catch {
    return EMPTY_STARTER_STATE;
  }
}

function writeStarterState(userId, state) {
  if (!userId) return;
  try {
    localStorage.setItem(`cf-starter-public-v1:${userId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

const IMAGE_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const EXT_TO_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};
const IMAGE_ACCEPT = Object.keys(IMAGE_TYPES).join(',');
const AUTO_TITLES = new Set(['Shared an image', 'Shared a photo']);
const PUBLIC_FREE_TOOLS = [
  { name: 'Bento Builder', desc: 'Custom 3D tray CAD', to: '/tools/bento-builder', icon: Layers3 },
  { name: '3D Studio', desc: 'Inspect STL & OBJ files', to: '/tools/studio', icon: Box },
  {
    name: 'Print Cost',
    desc: 'Cost & margin calculator',
    to: '/tools/print-cost',
    icon: IndianRupee,
  },
];
const GUIDELINES = [
  'Keep feedback specific, respectful, and constructive.',
  'Share builds, questions, and project photos.',
  'Like, reply, and repost helpful conversations.',
  'Never post spam, credentials, or payment details.',
];

const nameOf = (person) => person?.name?.trim() || 'Community member';
const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((v) => v[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'CM';

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function relativeTime(iso) {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(
    'en-IN',
    sameYear
      ? { day: 'numeric', month: 'short' }
      : { day: 'numeric', month: 'short', year: 'numeric' },
  );
}

function fullTimestamp(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function shouldShowTitle(post) {
  const title = (post.title || '').trim();
  if (!title || AUTO_TITLES.has(title)) return false;
  const firstLine = (post.body || '').trim().split('\n')[0]?.trim() || '';
  if (!firstLine) return true;
  const normalizedTitle = title.toLowerCase();
  const normalizedFirst = firstLine.toLowerCase();
  return normalizedFirst !== normalizedTitle && !normalizedFirst.startsWith(normalizedTitle);
}

function renderRichText(text) {
  if (!text) return null;
  const parts = String(text).split(/(https?:\/\/[^\s<]+)/g);
  return parts.map((part, idx) => {
    if (/^https?:\/\/[^\s<]+$/.test(part)) {
      const cleaned = part.replace(/[.,!?;:)]+$/, '');
      const trail = part.slice(cleaned.length);
      return (
        <React.Fragment key={idx}>
          <a href={cleaned} target="_blank" rel="noopener noreferrer" className="cf-post-link">
            {cleaned}
          </a>
          {trail}
        </React.Fragment>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function classifyFile(file) {
  if (!file) return { error: 'No file selected.' };
  let mime = (file.type || '').toLowerCase();
  if (!mime) {
    const ext = (file.name || '').split('.').pop()?.toLowerCase() || '';
    mime = EXT_TO_MIME[ext] || '';
  }
  const imageExt = IMAGE_TYPES[mime];
  if (!imageExt) {
    if (mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|avi|mkv|ogg)$/i.test(file.name || '')) {
      return {
        error: 'Video uploads are not allowed. Please select a JPG, PNG, WebP, or GIF image.',
      };
    }
    return { error: 'Unsupported format. Please select a JPG, PNG, WebP, or GIF image.' };
  }
  if (file.size <= 0) {
    return { error: 'This file appears to be empty.' };
  }
  if (file.size > MAX_BYTES) {
    return { error: 'This image is too large to upload. Please choose a smaller photo.' };
  }
  return {
    file,
    kind: 'image',
    mime,
    ext: imageExt,
  };
}

function CharRing({ count, max }) {
  const radius = 9;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.min(1, count / max);
  const offset = circumference * (1 - ratio);
  const remaining = max - count;
  const tone = remaining <= 100 ? 'danger' : remaining <= 500 ? 'warn' : 'ok';
  return (
    <div className={'cf-char-ring ' + tone} aria-label={`${remaining} characters remaining`}>
      {remaining <= 800 && <span className="cf-char-left">{remaining}</span>}
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <circle className="track" cx="12" cy="12" r={radius} />
        <circle
          className="fill"
          cx="12"
          cy="12"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
    </div>
  );
}

function safeExternalUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

export default function Community({
  user,
  admin = false,
  profile,
  notify = () => {},
  embedded = false,
  view = 'community',
  scope = 'public',
}) {
  const isAnnouncements = view === 'announcements';
  const isDashboardScope = !isAnnouncements && scope === 'dashboard';
  const activeScope = isDashboardScope ? 'dashboard' : 'public';
  const showToolsRail = !embedded && !isAnnouncements;
  const includeStarters = !isDashboardScope && !isAnnouncements;
  const [allowed, setAllowed] = useState(false);
  const [starterState, setStarterState] = useState(() => readStarterState(user?.id));
  const [checking, setChecking] = useState(true);
  const [posts, setPosts] = useState([]);
  const [notices, setNotices] = useState([]);
  const [preview, setPreview] = useState([]);
  const [users, setUsers] = useState({});
  const [likes, setLikes] = useState([]);
  const [reposts, setReposts] = useState([]);
  const [comments, setComments] = useState([]);
  const [mediaMap, setMediaMap] = useState({});
  const [activeTab, setActiveTab] = useState('All');
  const [query, setQuery] = useState('');
  const [composeCategory, setComposeCategory] = useState('Discussion');
  const [expanded, setExpanded] = useState(null);
  const [body, setBody] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [composerError, setComposerError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [replies, setReplies] = useState({});
  const [busyReply, setBusyReply] = useState(null);
  const [busyLike, setBusyLike] = useState(null);
  const [busyRepost, setBusyRepost] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const imageInputRef = useRef(null);
  const textareaRef = useRef(null);
  const replyInputRefs = useRef({});
  const revision = useRef(0);
  const copiedTimerRef = useRef(null);

  const attachedURL = useMemo(
    () => (attachment ? URL.createObjectURL(attachment.file) : null),
    [attachment],
  );
  useEffect(() => {
    return () => {
      if (attachedURL) URL.revokeObjectURL(attachedURL);
    };
  }, [attachedURL]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setStarterState(readStarterState(user?.id));
  }, [user?.id]);

  const updateStarterState = useCallback(
    (updater) => {
      setStarterState((prev) => {
        const next = updater(prev);
        writeStarterState(user?.id, next);
        return next;
      });
    },
    [user?.id],
  );

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(300, Math.max(44, el.scrollHeight))}px`;
  }, [body, allowed, checking]);

  const reload = useCallback(async () => {
    if (!db) {
      setChecking(false);
      setError('Connect Supabase and apply the community migrations to enable community.');
      return;
    }
    const token = ++revision.current;
    setLoading(true);
    setChecking(true);
    setError('');
    try {
      const accessRpc = isDashboardScope
        ? 'has_dashboard_community_access'
        : 'has_public_community_access';
      const [preResult, accessResult] = await Promise.all([
        isDashboardScope ? Promise.resolve({ data: [], error: null }) : db.rpc('community_preview'),
        user ? db.rpc(accessRpc) : Promise.resolve({ data: false, error: null }),
      ]);
      if (preResult.error) throw preResult.error;
      if (accessResult.error) throw accessResult.error;
      const rows = isDashboardScope ? [] : (preResult.data || []).slice(0, 2);
      const access = Boolean(accessResult.data);
      if (token !== revision.current) return;
      setAllowed(access);
      setPreview(rows);

      if (access) {
        let postQuery = db
          .from('posts')
          .select('id,user_id,title,body,category,created_at,image_path')
          .order('created_at', { ascending: false })
          .limit(100);
        postQuery = isAnnouncements
          ? postQuery.eq('category', 'Announcements')
          : postQuery.eq('scope', activeScope).neq('category', 'Announcements');

        const noticeQuery = isAnnouncements
          ? db
              .from('announcements')
              .select('id,title,body,link_url,published_at,created_at')
              .order('published_at', { ascending: false, nullsFirst: false })
              .order('created_at', { ascending: false })
              .limit(50)
          : Promise.resolve({ data: [], error: null });

        const [p, pr, n] = await Promise.all([
          postQuery,
          db.from('profiles').select('id,name').limit(1000),
          noticeQuery,
        ]);
        for (const q of [p, pr]) if (q.error) throw q.error;
        const noticeRows = n?.error ? [] : n?.data || [];

        const postRows = p.data || [];
        const postIds = postRows.map((post) => post.id);
        const [l, rp, c] = postIds.length
          ? await Promise.all([
              db.from('likes').select('user_id,post_id').in('post_id', postIds).limit(4000),
              db
                .from('reposts')
                .select('user_id,post_id,created_at')
                .in('post_id', postIds)
                .order('created_at', { ascending: false })
                .limit(4000),
              db
                .from('comments')
                .select('id,user_id,post_id,body,created_at')
                .in('post_id', postIds)
                .order('created_at', { ascending: true })
                .limit(1500),
            ])
          : [
              { data: [], error: null },
              { data: [], error: null },
              { data: [], error: null },
            ];
        for (const q of [l, rp, c]) if (q.error) throw q.error;

        const paths = postRows.map((post) => post.image_path).filter(Boolean);
        let nextMedia = {};

        if (paths.length) {
          const { data: signedList, error: signError } = await db.storage
            .from(BUCKET)
            .createSignedUrls(paths, SIGNED_TTL);
          if (!signError && Array.isArray(signedList)) {
            const byPath = new Map(
              signedList
                .filter((item) => item?.path && item?.signedUrl && !item.error)
                .map((item) => [item.path, item.signedUrl]),
            );
            nextMedia = Object.fromEntries(
              postRows
                .map((post) => {
                  const path = post.image_path;
                  const url = path ? byPath.get(path) : null;
                  if (!url) return null;
                  return [post.id, { kind: 'image', url, path }];
                })
                .filter(Boolean),
            );
          }
        }

        if (token !== revision.current) return;
        setPosts(postRows);
        setNotices(noticeRows);
        setUsers(Object.fromEntries((pr.data || []).map((v) => [v.id, v])));
        setLikes(l.data || []);
        setReposts(rp.data || []);
        setComments(c.data || []);
        setMediaMap(nextMedia);
      } else {
        setPosts([]);
        setNotices([]);
        setLikes([]);
        setReposts([]);
        setComments([]);
        setMediaMap({});
      }
    } catch (e) {
      if (token === revision.current) setError(e.message || 'Community could not load.');
    } finally {
      if (token === revision.current) {
        setChecking(false);
        setLoading(false);
      }
    }
  }, [user?.id, isAnnouncements, isDashboardScope, activeScope]);

  useEffect(() => {
    reload();
    return () => {
      revision.current += 1;
    };
  }, [reload]);

  const inform = (message) => notify(message);

  function selectFile(file) {
    if (!file) return;
    const result = classifyFile(file);
    if (result.error) {
      setComposerError(result.error);
      return;
    }
    setComposerError('');
    setAttachment(result);
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    if (!allowed || submitting) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) selectFile(file);
  }

  async function publish(event) {
    event?.preventDefault();
    if (!allowed || submitting || (!body.trim() && !attachment)) return;
    setSubmitting(true);
    setComposerError('');
    let uploadedPath = null;

    try {
      if (attachment) {
        uploadedPath = `${user.id}/${crypto.randomUUID()}.${attachment.ext}`;
        const { error: uploadError } = await db.storage
          .from(BUCKET)
          .upload(uploadedPath, attachment.file, {
            contentType: attachment.mime,
            cacheControl: '3600',
            upsert: false,
          });
        if (uploadError) throw uploadError;
      }

      const clean = body.trim().slice(0, MAX_BODY);
      const title = (clean.split('\n')[0]?.trim() || 'Shared a photo').slice(0, 200);

      const { error: insertError } = await db.from('posts').insert({
        user_id: user.id,
        title,
        body: clean,
        image_path: uploadedPath,
        scope: activeScope,
        category: isAnnouncements ? 'Announcements' : composeCategory,
      });
      if (insertError) throw insertError;

      setBody('');
      setAttachment(null);
      setComposerError('');
      inform('Post published.');
      await reload();
    } catch (e) {
      if (uploadedPath) {
        await db.storage
          .from(BUCKET)
          .remove([uploadedPath])
          .catch(() => {});
      }
      const raw = e?.message || '';
      const message = /exceeded the maximum allowed size|payload too large/i.test(raw)
        ? 'This file is too large to upload. Please choose a smaller photo.'
        : raw || 'Post could not be published.';
      setComposerError(message);
      inform(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function like(post) {
    if (!allowed || busyLike) return;
    if (post.isStarter) {
      updateStarterState((prev) => {
        const has = prev.likes.includes(post.id);
        return {
          ...prev,
          likes: has ? prev.likes.filter((id) => id !== post.id) : [...prev.likes, post.id],
        };
      });
      return;
    }
    setBusyLike(post.id);
    const existing = likes.some((v) => v.post_id === post.id && v.user_id === user.id);
    setLikes((old) =>
      existing
        ? old.filter((x) => !(x.post_id === post.id && x.user_id === user.id))
        : [...old, { post_id: post.id, user_id: user.id }],
    );
    try {
      const result = existing
        ? await db.from('likes').delete().eq('post_id', post.id).eq('user_id', user.id)
        : await db.from('likes').insert({ post_id: post.id, user_id: user.id });
      if (result.error) throw result.error;
    } catch (e) {
      setLikes((old) =>
        existing
          ? [...old, { post_id: post.id, user_id: user.id }]
          : old.filter((x) => !(x.post_id === post.id && x.user_id === user.id)),
      );
      inform(e.message || 'Could not update like.');
    } finally {
      setBusyLike(null);
    }
  }

  async function toggleRepost(post) {
    if (!allowed || busyRepost) return;
    if (post.isStarter) {
      updateStarterState((prev) => {
        const has = prev.reposts.some((r) => r.post_id === post.id);
        const next = has
          ? prev.reposts.filter((r) => r.post_id !== post.id)
          : [
              { post_id: post.id, user_id: user.id, created_at: new Date().toISOString() },
              ...prev.reposts,
            ];
        return { ...prev, reposts: next };
      });
      return;
    }
    setBusyRepost(post.id);
    const existing = reposts.find((v) => v.post_id === post.id && v.user_id === user.id);
    const optimisticRow = {
      post_id: post.id,
      user_id: user.id,
      created_at: new Date().toISOString(),
    };
    setReposts((old) =>
      existing
        ? old.filter((x) => !(x.post_id === post.id && x.user_id === user.id))
        : [optimisticRow, ...old],
    );
    try {
      const result = existing
        ? await db.from('reposts').delete().eq('post_id', post.id).eq('user_id', user.id)
        : await db.from('reposts').insert({ post_id: post.id, user_id: user.id });
      if (result.error) throw result.error;
      inform(existing ? 'Repost removed.' : 'Reposted to the feed.');
    } catch (e) {
      setReposts((old) =>
        existing
          ? [existing, ...old]
          : old.filter((x) => !(x.post_id === post.id && x.user_id === user.id)),
      );
      inform(e.message || 'Could not update repost.');
    } finally {
      setBusyRepost(null);
    }
  }

  function openReplies(postId) {
    const opening = expanded !== postId;
    setExpanded(opening ? postId : null);
    if (opening) {
      setTimeout(() => {
        replyInputRefs.current[postId]?.focus();
      }, 40);
    }
  }

  async function reply(event, postId) {
    event.preventDefault();
    const val = (replies[postId] || '').trim();
    if (!val || busyReply || !allowed) return;
    if (String(postId).startsWith('starter-')) {
      const localReply = {
        id: `local-${crypto.randomUUID()}`,
        user_id: user.id,
        author_name: nameOf(profile || { name: user?.user_metadata?.name }),
        post_id: postId,
        body: val.slice(0, 3000),
        created_at: new Date().toISOString(),
        isLocalReply: true,
      };
      updateStarterState((prev) => ({ ...prev, comments: [...prev.comments, localReply] }));
      setReplies((x) => ({ ...x, [postId]: '' }));
      return;
    }
    setBusyReply(postId);
    try {
      const { error: insertError } = await db.from('comments').insert({
        post_id: postId,
        user_id: user.id,
        body: val.slice(0, 3000),
      });
      if (insertError) throw insertError;
      setReplies((x) => ({ ...x, [postId]: '' }));
      await reload();
    } catch (e) {
      inform(e.message || 'Reply could not be posted.');
    } finally {
      setBusyReply(null);
    }
  }

  async function deletePost(post) {
    if (post.isStarter || deletingId) return;
    const ok = await askConfirm({
      title: 'Delete post?',
      message: 'Delete this post and its media? This action cannot be undone.',
      confirmLabel: 'Delete post',
      tone: 'danger',
    });
    if (!ok) return;
    setDeletingId(post.id);
    try {
      const { error: deleteError } = await db.from('posts').delete().eq('id', post.id);
      if (deleteError) throw deleteError;
      const mediaPath = post.image_path;
      if (mediaPath) {
        await db.storage
          .from(BUCKET)
          .remove([mediaPath])
          .catch(() => {});
      }
      await reload();
    } catch (e) {
      inform(e.message || 'Could not delete post.');
    } finally {
      setDeletingId(null);
    }
  }

  async function deleteReply(commentId, isLocalReply = false) {
    const ok = await askConfirm({
      title: 'Remove reply?',
      message: 'Are you sure you want to remove this reply?',
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    if (isLocalReply) {
      updateStarterState((prev) => ({
        ...prev,
        comments: prev.comments.filter((c) => c.id !== commentId),
      }));
      return;
    }
    const { error: deleteError } = await db.from('comments').delete().eq('id', commentId);
    if (deleteError) inform(deleteError.message);
    else await reload();
  }

  function copyPostLink(postId) {
    const basePath = isDashboardScope
      ? '/app/community'
      : isAnnouncements
        ? '/app/announcements'
        : '/community';
    const url = `${window.location.origin}${basePath}#post-${postId}`;
    navigator.clipboard?.writeText(url).then(
      () => {
        setCopiedId(postId);
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => setCopiedId(null), 1800);
        inform('Post link copied.');
      },
      () => inform('Could not copy link.'),
    );
  }

  const allFeedPosts = useMemo(() => {
    if (!includeStarters) return posts;
    return [...posts, ...STARTER_PUBLIC_POSTS];
  }, [includeStarters, posts]);

  const repostsByPost = useMemo(() => {
    const map = new Map();
    for (const row of reposts) {
      if (!map.has(row.post_id)) map.set(row.post_id, []);
      map.get(row.post_id).push(row);
    }
    if (includeStarters) {
      for (const row of starterState.reposts) {
        if (!map.has(row.post_id)) map.set(row.post_id, []);
        map.get(row.post_id).push(row);
      }
    }
    return map;
  }, [reposts, includeStarters, starterState.reposts]);

  const tabCounts = useMemo(() => {
    const postIds = new Set(allFeedPosts.map((p) => p.id));
    const counts = { All: allFeedPosts.length, Reposted: 0 };
    for (const [pid] of repostsByPost) if (postIds.has(pid)) counts.Reposted += 1;
    for (const cat of POST_CATEGORIES) counts[cat] = 0;
    for (const p of allFeedPosts) {
      if (counts[p.category] !== undefined) counts[p.category] += 1;
    }
    return counts;
  }, [allFeedPosts, repostsByPost]);

  const activeReplyCount = useMemo(() => {
    const postIds = new Set(posts.map((p) => p.id));
    const liveCount = comments.filter((c) => postIds.has(c.post_id)).length;
    if (!includeStarters) return liveCount;
    const starterCount =
      STARTER_PUBLIC_POSTS.reduce((sum, p) => sum + p.starterComments.length, 0) +
      starterState.comments.length;
    return liveCount + starterCount;
  }, [posts, comments, includeStarters, starterState.comments.length]);

  const activeRepostCount = useMemo(() => {
    const postIds = new Set(posts.map((p) => p.id));
    const liveCount = reposts.filter((r) => postIds.has(r.post_id)).length;
    if (!includeStarters) return liveCount;
    const starterCount =
      STARTER_PUBLIC_POSTS.reduce((sum, p) => sum + p.baseReposts, 0) + starterState.reposts.length;
    return liveCount + starterCount;
  }, [posts, reposts, includeStarters, starterState.reposts.length]);

  const filteredNotices = useMemo(() => {
    if (!isAnnouncements) return [];
    const q = query.trim().toLowerCase();
    if (!q) return notices;
    return notices.filter(
      (item) =>
        String(item.title || '')
          .toLowerCase()
          .includes(q) ||
        String(item.body || '')
          .toLowerCase()
          .includes(q),
    );
  }, [isAnnouncements, notices, query]);

  const isPreview = !allowed;
  const visible = useMemo(() => {
    if (isPreview) {
      return includeStarters ? [...preview, ...STARTER_PUBLIC_POSTS] : preview;
    }
    const q = query.trim().toLowerCase();
    let list = allFeedPosts;
    if (!isAnnouncements) {
      if (activeTab === 'Reposted') {
        list = [...allFeedPosts]
          .filter((p) => (repostsByPost.get(p.id)?.length || 0) > 0)
          .sort((a, b) => {
            const at = repostsByPost.get(a.id)?.[0]?.created_at || a.created_at;
            const bt = repostsByPost.get(b.id)?.[0]?.created_at || b.created_at;
            return String(bt).localeCompare(String(at));
          });
      } else if (activeTab !== 'All') {
        list = allFeedPosts.filter((p) => p.category === activeTab);
      }
    }
    if (!q) return list;
    return list.filter((p) => {
      const author = (p.author_name || nameOf(users[p.user_id])).toLowerCase();
      return (
        author.includes(q) ||
        String(p.title || '')
          .toLowerCase()
          .includes(q) ||
        String(p.body || '')
          .toLowerCase()
          .includes(q) ||
        String(p.category || '')
          .toLowerCase()
          .includes(q)
      );
    });
  }, [
    isPreview,
    includeStarters,
    preview,
    allFeedPosts,
    isAnnouncements,
    activeTab,
    repostsByPost,
    query,
    users,
  ]);

  const visibleEmpty = visible.length === 0 && filteredNotices.length === 0;

  function startPrompt(nextCategory) {
    setComposeCategory(nextCategory);
    setActiveTab('All');
    textareaRef.current?.focus();
  }

  const currentAuthorName = nameOf(profile || { name: user?.user_metadata?.name });
  const canSubmit = !submitting && (Boolean(body.trim()) || Boolean(attachment));
  const charCount = body.length;
  const placeholderByCategory = {
    Discussion: 'What are you building or learning today?',
    Questions: 'What are you stuck on? Add details so members can help…',
    Wins: 'Share a print, milestone, or project you shipped…',
    Announcements: 'Share an update with the community…',
  };

  return (
    <div className={embedded ? 'cf-community-page cf-community-embedded' : 'cf-community-page'}>
      <main className={'cf-community-container' + (showToolsRail ? ' has-tools' : '')}>
        {!showToolsRail && (
          <header className="cf-community-head">
            <h1>
              {isAnnouncements
                ? 'Announcements'
                : isDashboardScope
                  ? 'Student Community'
                  : 'Public Community'}
            </h1>
            <div className="cf-community-head-actions">
              {allowed && (
                <label className="cf-head-search">
                  <Search size={15} aria-hidden="true" />
                  <input
                    type="search"
                    placeholder={isAnnouncements ? 'Search announcements…' : 'Search posts…'}
                    aria-label={isAnnouncements ? 'Search announcements' : 'Search community posts'}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search"
                      className="cf-search-clear"
                    >
                      <X size={13} />
                    </button>
                  )}
                </label>
              )}
              <button
                type="button"
                className="cf-icon-btn"
                onClick={reload}
                disabled={loading}
                aria-label="Refresh feed"
                title="Refresh feed"
              >
                <RefreshCw size={16} className={loading ? 'cf-spin' : ''} />
              </button>
            </div>
          </header>
        )}

        <div className={'cf-community-columns' + (showToolsRail ? ' has-tools' : '')}>
          {showToolsRail && (
            <aside className="cf-tools-rail" aria-label="Community navigation and free tools">
              <div className="cf-community-card cf-rail-shell">
                <div className="cf-rail-brandrow">
                  <Link to="/" className="cf-community-wordmark">
                    <BrandLogo width={116} />
                  </Link>
                  <Link
                    to={user ? '/app' : '/login?next=%2Fcommunity'}
                    className="cf-rail-mobile-cta"
                  >
                    {user ? 'Dashboard' : 'Sign in'}
                  </Link>
                </div>

                <nav className="cf-rail-nav" aria-label="Public navigation">
                  <span className="cf-rail-link active" aria-current="page">
                    <Users size={16} aria-hidden="true" />
                    <span>Community</span>
                  </span>
                  <Link to="/courses" className="cf-rail-link">
                    <BookOpen size={16} aria-hidden="true" />
                    <span>Courses</span>
                  </Link>
                  <Link to="/tools" className="cf-rail-link">
                    <Wrench size={16} aria-hidden="true" />
                    <span>Free tools</span>
                  </Link>
                  <Link
                    to={user ? '/app' : '/login?next=%2Fcommunity'}
                    className="cf-rail-link cf-rail-account-link"
                  >
                    {user ? (
                      <LayoutDashboard size={16} aria-hidden="true" />
                    ) : (
                      <LogIn size={16} aria-hidden="true" />
                    )}
                    <span>{user ? 'Dashboard' : 'Sign in'}</span>
                  </Link>
                </nav>

                <div className="cf-rail-divider" />

                <span className="cf-side-kicker">Free tools</span>
                <div className="cf-tools-list">
                  {PUBLIC_FREE_TOOLS.map(({ name, desc, to, icon: Icon }) => (
                    <Link key={to} to={to} className="cf-tool-item">
                      <span className="cf-tool-item-icon" aria-hidden="true">
                        <Icon size={16} />
                      </span>
                      <span className="cf-tool-item-copy">
                        <strong>
                          {name} <ToolStatus id={to.split('/').pop()} />
                        </strong>
                        <small>{desc}</small>
                      </span>
                      <ArrowUpRight className="cf-tool-item-arrow" size={14} aria-hidden="true" />
                    </Link>
                  ))}
                </div>

                <div className="cf-rail-foot">
                  {user ? (
                    <Link to="/app" className="cf-rail-profile">
                      <span className="cf-community-avatar sm self">
                        {initials(currentAuthorName)}
                      </span>
                      <span className="cf-rail-profile-copy">
                        <strong>{currentAuthorName}</strong>
                        <small>Open dashboard</small>
                      </span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link
                      to="/login?next=%2Fcommunity"
                      className="cf-community-primary cf-rail-cta"
                    >
                      Sign in to post <ArrowRight size={14} />
                    </Link>
                  )}
                </div>
              </div>
            </aside>
          )}
          <section className="cf-community-stream" aria-label="Community feed">
            {showToolsRail && (
              <header className="cf-community-head cf-stream-head">
                <div className="cf-stream-title">
                  <h1>Public Community</h1>
                  <span className="cf-stream-count">
                    {allFeedPosts.length} posts · {activeReplyCount} replies
                  </span>
                </div>
                <div className="cf-community-head-actions">
                  {allowed && (
                    <label className="cf-head-search">
                      <Search size={15} aria-hidden="true" />
                      <input
                        type="search"
                        placeholder="Search posts…"
                        aria-label="Search community posts"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                      {query && (
                        <button
                          type="button"
                          onClick={() => setQuery('')}
                          aria-label="Clear search"
                          className="cf-search-clear"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </label>
                  )}
                  <button
                    type="button"
                    className="cf-icon-btn"
                    onClick={reload}
                    disabled={loading}
                    aria-label="Refresh feed"
                    title="Refresh feed"
                  >
                    <RefreshCw size={16} className={loading ? 'cf-spin' : ''} />
                  </button>
                </div>
              </header>
            )}
            {error && (
              <div className="cf-community-alert" role="alert">
                <span>{error}</span>
                <button type="button" onClick={reload}>
                  <RefreshCw size={14} /> Retry
                </button>
              </div>
            )}

            {checking && (
              <div className="cf-community-card cf-feed-shell cf-skeleton-wrap" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <div className="cf-skeleton-row" key={i}>
                    <span className="cf-skeleton-avatar" />
                    <div className="cf-skeleton-lines">
                      <span className="short" />
                      <span className="long" />
                      <span className="mid" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!checking && isPreview && (
              <div className="cf-community-gate">
                <div className="cf-community-gatehead">
                  <span className="cf-gate-icon">
                    <LockKeyhole size={18} />
                  </span>
                  <div>
                    <strong>
                      {isDashboardScope
                        ? 'Course members only'
                        : 'Sign in to join the Public Community'}
                    </strong>
                    <p>
                      {isDashboardScope
                        ? 'The main Student Community is reserved for enrolled course members. You can still post and connect freely in the Public Community.'
                        : 'Log in free to post updates and photos, like, reply, and repost — plus use all 3 free tools on the left.'}
                    </p>
                  </div>
                </div>
                <div className="cf-community-gateactions">
                  {isDashboardScope ? (
                    <>
                      <Link to="/community" className="cf-community-primary">
                        Public Community <ArrowRight size={16} />
                      </Link>
                      <Link to="/courses" className="cf-community-secondary">
                        Explore courses
                      </Link>
                    </>
                  ) : (
                    <>
                      <Link to="/login?next=%2Fcommunity" className="cf-community-primary">
                        Sign in <ArrowRight size={16} />
                      </Link>
                      <Link
                        to="/login?mode=signup&next=%2Fcommunity"
                        className="cf-community-secondary"
                      >
                        Create account
                      </Link>
                    </>
                  )}
                </div>
              </div>
            )}

            {!checking && allowed && (
              <div className="cf-community-card cf-feed-shell">
                {!isAnnouncements && (
                  <div className="cf-feedtabs" role="group" aria-label="Filter discussions">
                    {FILTER_TABS.map((tab) => {
                      const count = tabCounts[tab] || 0;
                      return (
                        <button
                          key={tab}
                          type="button"
                          aria-pressed={activeTab === tab}
                          className={activeTab === tab ? 'selected' : ''}
                          onClick={() => setActiveTab(tab)}
                        >
                          <span>{tab}</span>
                          {tab !== 'All' && count > 0 && <small>{count}</small>}
                        </button>
                      );
                    })}
                  </div>
                )}

                {(!isAnnouncements || admin) && (
                  <form
                    className={'cf-composer' + (dragging ? ' is-dragging' : '')}
                    onSubmit={publish}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!dragging) setDragging(true);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
                    }}
                    onDrop={handleDrop}
                  >
                    {dragging && (
                      <div className="cf-drop-banner" aria-hidden="true">
                        <Sparkles size={16} />
                        <span>Drop photo to attach</span>
                      </div>
                    )}
                    <span className="cf-community-avatar self">{initials(currentAuthorName)}</span>
                    <div className="cf-composer-main">
                      <textarea
                        ref={textareaRef}
                        rows={1}
                        aria-label={
                          isAnnouncements ? 'Write an announcement' : 'Write a community post'
                        }
                        placeholder={
                          isAnnouncements
                            ? 'Share an official update with students…'
                            : placeholderByCategory[composeCategory] ||
                              placeholderByCategory.Discussion
                        }
                        maxLength={MAX_BODY}
                        value={body}
                        disabled={submitting}
                        onChange={(e) => setBody(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && canSubmit) {
                            e.preventDefault();
                            publish();
                          }
                        }}
                      />

                      {attachment && (
                        <div className="cf-media-preview">
                          <img src={attachedURL} alt="Selected upload preview" />
                          <span className="cf-media-badge">
                            Photo · {formatBytes(attachment.file.size)}
                          </span>
                          <button
                            type="button"
                            className="cf-media-remove"
                            aria-label="Remove attachment"
                            disabled={submitting}
                            onClick={() => {
                              setAttachment(null);
                              setComposerError('');
                            }}
                          >
                            <X size={15} />
                          </button>
                        </div>
                      )}

                      {composerError && (
                        <div className="cf-composer-error" role="alert">
                          {composerError}
                        </div>
                      )}

                      {submitting && attachment && (
                        <div className="cf-upload-status" role="status">
                          <span className="cf-status-dot" aria-hidden="true" />
                          Uploading {attachment.kind} ({formatBytes(attachment.file.size)})… Keep
                          this tab open.
                        </div>
                      )}

                      <div className="cf-composer-bar">
                        <input
                          ref={imageInputRef}
                          type="file"
                          accept={IMAGE_ACCEPT}
                          hidden
                          onChange={(e) => {
                            selectFile(e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                        <div className="cf-composer-tools">
                          <button
                            type="button"
                            className="cf-tool-btn"
                            disabled={submitting}
                            onClick={() => imageInputRef.current?.click()}
                            aria-label="Attach photo"
                            title="Add photo"
                          >
                            <ImagePlus size={16} />
                            <span>Photo</span>
                          </button>
                          {!isAnnouncements && (
                            <>
                              <span className="cf-tool-sep" aria-hidden="true" />
                              <div className="cf-select-wrap">
                                <select
                                  aria-label="Post category"
                                  className="cf-category-select"
                                  disabled={submitting}
                                  value={composeCategory}
                                  onChange={(e) => setComposeCategory(e.target.value)}
                                >
                                  {POST_CATEGORIES.map((x) => (
                                    <option key={x}>{x}</option>
                                  ))}
                                </select>
                                <ChevronDown size={13} aria-hidden="true" />
                              </div>
                            </>
                          )}
                        </div>

                        <div className="cf-composer-submit">
                          {charCount > 0 && <CharRing count={charCount} max={MAX_BODY} />}
                          {body.trim().length > 0 && !submitting && (
                            <kbd className="cf-kbd">⌘↵</kbd>
                          )}
                          <button type="submit" className="cf-post-btn" disabled={!canSubmit}>
                            {submitting ? 'Posting…' : isAnnouncements ? 'Publish' : 'Post'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </form>
                )}

                {visibleEmpty ? (
                  <div className="cf-empty-feed">
                    <span className="cf-empty-icon" aria-hidden="true">
                      {query ? (
                        <Search size={22} />
                      ) : isAnnouncements ? (
                        <Megaphone size={22} />
                      ) : (
                        <MessageCircle size={22} />
                      )}
                    </span>
                    <h3>
                      {query
                        ? isAnnouncements
                          ? 'No matching announcements'
                          : 'No matching posts'
                        : isAnnouncements
                          ? 'No announcements yet'
                          : activeTab === 'Reposted'
                            ? 'No reposts yet'
                            : activeTab === 'All'
                              ? 'No posts yet'
                              : `No posts in ${activeTab}`}
                    </h3>
                    <p>
                      {query
                        ? 'Try another search term or clear the filter.'
                        : isAnnouncements
                          ? 'Official course updates, live schedules, and release notes will appear here.'
                          : activeTab === 'Reposted'
                            ? 'Posts reshared by members will collect here.'
                            : 'Share a build update, ask a question, or attach a photo.'}
                    </p>
                    {query ? (
                      <button
                        type="button"
                        className="cf-community-secondary"
                        onClick={() => setQuery('')}
                      >
                        Clear search
                      </button>
                    ) : (
                      !isAnnouncements &&
                      activeTab !== 'Reposted' && (
                        <div className="cf-starter-pills">
                          <button type="button" onClick={() => startPrompt('Discussion')}>
                            Start a discussion
                          </button>
                          <button type="button" onClick={() => startPrompt('Questions')}>
                            Ask a question
                          </button>
                          <button type="button" onClick={() => startPrompt('Wins')}>
                            Share a win
                          </button>
                        </div>
                      )
                    )}
                  </div>
                ) : (
                  <div className="cf-feed-list">
                    {filteredNotices.map((notice) => {
                      const href = safeExternalUrl(notice.link_url);
                      const when = notice.published_at || notice.created_at;
                      return (
                        <article className="cf-post-row cf-notice-row" key={'notice-' + notice.id}>
                          <div className="cf-post-main">
                            <span className="cf-community-avatar notice" aria-hidden="true">
                              <Megaphone size={16} />
                            </span>
                            <div className="cf-post-content">
                              <div className="cf-post-meta">
                                <div className="cf-post-meta-left">
                                  <strong>3dmillionaire</strong>
                                  <span className="cf-dot" aria-hidden="true">
                                    ·
                                  </span>
                                  <time dateTime={when} title={fullTimestamp(when)}>
                                    {relativeTime(when)}
                                  </time>
                                  <span className="cf-cat-pill cat-announcements">Official</span>
                                </div>
                              </div>
                              {notice.title && <h2 className="cf-post-title">{notice.title}</h2>}
                              {notice.body && (
                                <p className="cf-post-text">{renderRichText(notice.body)}</p>
                              )}
                              {href && (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="cf-notice-link"
                                >
                                  Open link <ArrowUpRight size={14} />
                                </a>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                    {visible.map((post) => {
                      const isStarter = Boolean(post.isStarter);
                      const author = isStarter ? post.author_name : nameOf(users[post.user_id]);
                      const own = !isStarter && (admin || post.user_id === user?.id);
                      const postLikes = isStarter ? [] : likes.filter((l) => l.post_id === post.id);
                      const liked = isStarter
                        ? starterState.likes.includes(post.id)
                        : postLikes.some((l) => l.user_id === user?.id);
                      const likeCount = isStarter
                        ? (post.baseLikes || 0) + (liked ? 1 : 0)
                        : postLikes.length;
                      const postReposts = repostsByPost.get(post.id) || [];
                      const repostedByMe = postReposts.some((r) => r.user_id === user?.id);
                      const repostCount = isStarter
                        ? (post.baseReposts || 0) + (repostedByMe ? 1 : 0)
                        : postReposts.length;
                      const latestReposter = postReposts[0]
                        ? postReposts[0].user_id === user?.id
                          ? 'You'
                          : nameOf(users[postReposts[0].user_id])
                        : null;
                      const postReplies = isStarter
                        ? [
                            ...(post.starterComments || []),
                            ...starterState.comments.filter((c) => c.post_id === post.id),
                          ]
                        : comments.filter((c) => c.post_id === post.id);
                      const media = isStarter ? null : mediaMap[post.id];
                      const showTitle = shouldShowTitle(post);
                      const isExpanded = expanded === post.id;

                      return (
                        <article className="cf-post-row" id={`post-${post.id}`} key={post.id}>
                          {latestReposter && (
                            <div className="cf-repost-banner">
                              <Repeat2 size={13} />
                              <span>
                                {repostedByMe ? 'You reposted' : `${latestReposter} reposted`}
                                {repostCount > 1 ? ` · ${repostCount}` : ''}
                              </span>
                            </div>
                          )}
                          <div className="cf-post-main">
                            <span
                              className={
                                'cf-community-avatar' + (post.user_id === user?.id ? ' self' : '')
                              }
                            >
                              {initials(author)}
                            </span>
                            <div className="cf-post-content">
                              <div className="cf-post-meta">
                                <div className="cf-post-meta-left">
                                  <strong>{author}</strong>
                                  <span className="cf-dot" aria-hidden="true">
                                    ·
                                  </span>
                                  <time
                                    dateTime={post.created_at}
                                    title={fullTimestamp(post.created_at)}
                                  >
                                    {relativeTime(post.created_at)}
                                  </time>
                                  <span
                                    className={
                                      'cf-cat-pill cat-' +
                                      String(post.category || 'discussion').toLowerCase()
                                    }
                                  >
                                    {post.category}
                                  </span>
                                </div>
                                {own && (
                                  <button
                                    type="button"
                                    className="cf-post-delete"
                                    aria-label="Delete post"
                                    title="Delete post"
                                    disabled={deletingId === post.id}
                                    onClick={() => deletePost(post)}
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                )}
                              </div>

                              {showTitle && <h2 className="cf-post-title">{post.title}</h2>}
                              {post.body && (
                                <p className="cf-post-text">{renderRichText(post.body)}</p>
                              )}

                              {media?.kind === 'image' && (
                                <button
                                  type="button"
                                  className="cf-media-frame cf-media-image-btn"
                                  onClick={() =>
                                    setLightbox({
                                      url: media.url,
                                      alt: post.title || 'Community photo',
                                    })
                                  }
                                  aria-label="View full image"
                                >
                                  <img
                                    src={media.url}
                                    alt={post.title || 'Community member photo'}
                                    loading="lazy"
                                  />
                                </button>
                              )}

                              <div className="cf-post-actions">
                                <button
                                  type="button"
                                  onClick={() => openReplies(post.id)}
                                  className={'cf-act-reply' + (isExpanded ? ' active' : '')}
                                  aria-expanded={isExpanded}
                                  aria-label={`Comments (${postReplies.length})`}
                                  title="Reply"
                                >
                                  <MessageCircle size={16} />
                                  <span className="cf-action-label">Reply</span>
                                  {postReplies.length > 0 && (
                                    <span className="cf-action-count">{postReplies.length}</span>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleRepost(post)}
                                  disabled={busyRepost === post.id}
                                  className={'cf-act-repost' + (repostedByMe ? ' reposted' : '')}
                                  aria-pressed={repostedByMe}
                                  aria-label={repostedByMe ? 'Undo repost' : 'Repost'}
                                  title={repostedByMe ? 'Undo repost' : 'Repost'}
                                >
                                  <Repeat2 size={17} />
                                  <span className="cf-action-label">Repost</span>
                                  {repostCount > 0 && (
                                    <span className="cf-action-count">{repostCount}</span>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => like(post)}
                                  disabled={busyLike === post.id}
                                  className={'cf-act-like' + (liked ? ' liked' : '')}
                                  aria-pressed={liked}
                                  aria-label={liked ? 'Unlike post' : 'Like post'}
                                  title={liked ? 'Unlike' : 'Like'}
                                >
                                  <Heart size={16} fill={liked ? 'currentColor' : 'none'} />
                                  <span className="cf-action-label">Like</span>
                                  {likeCount > 0 && (
                                    <span className="cf-action-count">{likeCount}</span>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => copyPostLink(post.id)}
                                  className="cf-act-share"
                                  aria-label="Copy link to post"
                                  title="Copy link"
                                >
                                  {copiedId === post.id ? (
                                    <Check size={15} />
                                  ) : (
                                    <Share2 size={15} />
                                  )}
                                  <span>{copiedId === post.id ? 'Copied' : 'Share'}</span>
                                </button>
                              </div>

                              {isExpanded && (
                                <div className="cf-replies">
                                  {postReplies.length === 0 && (
                                    <p className="cf-no-replies">
                                      No replies yet. Add the first comment below.
                                    </p>
                                  )}
                                  {postReplies.map((c) => {
                                    const replier = c.author_name || nameOf(users[c.user_id]);
                                    const canDeleteReply =
                                      c.isLocalReply ||
                                      (!c.isStarter && (admin || c.user_id === user.id));
                                    return (
                                      <div className="cf-reply" key={c.id}>
                                        <span
                                          className={
                                            'cf-community-avatar sm' +
                                            (c.user_id === user?.id ? ' self' : '')
                                          }
                                        >
                                          {initials(replier)}
                                        </span>
                                        <div className="cf-reply-body">
                                          <div className="cf-reply-meta">
                                            <strong>{replier}</strong>
                                            <span className="cf-dot" aria-hidden="true">
                                              ·
                                            </span>
                                            <time
                                              dateTime={c.created_at}
                                              title={fullTimestamp(c.created_at)}
                                            >
                                              {relativeTime(c.created_at)}
                                            </time>
                                          </div>
                                          <p>{renderRichText(c.body)}</p>
                                        </div>
                                        {canDeleteReply && (
                                          <button
                                            type="button"
                                            className="cf-reply-delete"
                                            title="Remove reply"
                                            aria-label="Remove reply"
                                            onClick={() =>
                                              deleteReply(c.id, Boolean(c.isLocalReply))
                                            }
                                          >
                                            <Trash2 size={14} />
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })}

                                  <form
                                    onSubmit={(e) => reply(e, post.id)}
                                    className="cf-reply-form"
                                  >
                                    <span className="cf-community-avatar sm self">
                                      {initials(currentAuthorName)}
                                    </span>
                                    <input
                                      ref={(el) => {
                                        replyInputRefs.current[post.id] = el;
                                      }}
                                      maxLength={3000}
                                      aria-label="Write a reply"
                                      placeholder="Post your reply…"
                                      value={replies[post.id] || ''}
                                      onChange={(e) =>
                                        setReplies((v) => ({ ...v, [post.id]: e.target.value }))
                                      }
                                    />
                                    <button
                                      type="submit"
                                      disabled={
                                        busyReply === post.id || !(replies[post.id] || '').trim()
                                      }
                                      aria-label="Send reply"
                                    >
                                      <Send size={15} />
                                    </button>
                                  </form>
                                </div>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {!checking && isPreview && !isDashboardScope && (
              <div className="cf-community-card cf-feed-shell">
                {visible.length === 0 ? (
                  <div className="cf-empty-feed">
                    <h3>No highlights yet</h3>
                    <p>Sign in and publish the first post or photo.</p>
                  </div>
                ) : (
                  <div className="cf-feed-list">
                    {visible.map((post) => {
                      const author = post.author_name || 'Community member';
                      const showTitle = shouldShowTitle(post);
                      return (
                        <article className="cf-post-row" key={post.id}>
                          <div className="cf-post-main">
                            <span className="cf-community-avatar">{initials(author)}</span>
                            <div className="cf-post-content">
                              <div className="cf-post-meta">
                                <div className="cf-post-meta-left">
                                  <strong>{author}</strong>
                                  <span className="cf-dot" aria-hidden="true">
                                    ·
                                  </span>
                                  <time
                                    dateTime={post.created_at}
                                    title={fullTimestamp(post.created_at)}
                                  >
                                    {relativeTime(post.created_at)}
                                  </time>
                                  <span
                                    className={
                                      'cf-cat-pill cat-' +
                                      String(post.category || 'discussion').toLowerCase()
                                    }
                                  >
                                    {post.category}
                                  </span>
                                </div>
                              </div>
                              {showTitle && <h2 className="cf-post-title">{post.title}</h2>}
                              {post.body && (
                                <p className="cf-post-text">{renderRichText(post.body)}</p>
                              )}
                              <div className="cf-preview-foot">
                                <LockKeyhole size={14} />
                                <span>Sign in to view media, like, reply, and repost.</span>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          <aside className="cf-community-side">
            {allowed ? (
              isAnnouncements ? (
                <div className="cf-community-card cf-side-rules">
                  <span className="cf-side-kicker">About this channel</span>
                  <ol>
                    <li>
                      <span>01</span>
                      <p>Official updates from the 3dmillionaire team.</p>
                    </li>
                    <li>
                      <span>02</span>
                      <p>Live class notices, releases, and schedule changes.</p>
                    </li>
                    <li>
                      <span>03</span>
                      <p>Reply or repost announcements to share with peers.</p>
                    </li>
                  </ol>
                  <Link to="/app/community" className="cf-side-backlink">
                    Back to Community <ArrowRight size={14} />
                  </Link>
                </div>
              ) : (
                <>
                  <div className="cf-community-card cf-side-pulse">
                    <span className="cf-side-kicker">Your activity</span>
                    <div className="cf-side-user">
                      <span className="cf-community-avatar self">
                        {initials(currentAuthorName)}
                      </span>
                      <div>
                        <strong>{currentAuthorName}</strong>
                        <small>{admin ? 'Administrator' : 'Member'}</small>
                      </div>
                    </div>
                    <div className="cf-side-metrics">
                      <div>
                        <b>{allFeedPosts.length}</b>
                        <span>Posts</span>
                      </div>
                      <div>
                        <b>{activeReplyCount}</b>
                        <span>Replies</span>
                      </div>
                      <div>
                        <b>{activeRepostCount}</b>
                        <span>Reposts</span>
                      </div>
                    </div>
                  </div>
                  <div className="cf-community-card cf-side-rules">
                    <span className="cf-side-kicker">Guidelines</span>
                    <ol>
                      {GUIDELINES.map((rule, index) => (
                        <li key={rule}>
                          <span>{String(index + 1).padStart(2, '0')}</span>
                          <p>{rule}</p>
                        </li>
                      ))}
                    </ol>
                  </div>
                </>
              )
            ) : (
              <>
                <div className="cf-community-card cf-community-invite">
                  <span className="cf-side-kicker">
                    {isDashboardScope ? 'Student space' : 'Public Community'}
                  </span>
                  <h3>{isDashboardScope ? 'Enrolled members only.' : 'Build in public.'}</h3>
                  <p>
                    {isDashboardScope
                      ? 'Enrolled students get access to the private Student Community inside the dashboard.'
                      : 'Sign in free to publish updates and photos — and join every thread.'}
                  </p>
                  <Link
                    to={isDashboardScope ? '/courses' : '/login?next=%2Fcommunity'}
                    className="cf-community-primary"
                  >
                    {isDashboardScope ? 'Explore courses' : 'Sign in'} <ArrowRight size={15} />
                  </Link>
                </div>
                <div className="cf-community-card cf-side-rules">
                  <span className="cf-side-kicker">Guidelines</span>
                  <ol>
                    {GUIDELINES.map((rule, index) => (
                      <li key={rule}>
                        <span>{String(index + 1).padStart(2, '0')}</span>
                        <p>{rule}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              </>
            )}
          </aside>
        </div>
      </main>

      {lightbox && (
        <div
          className="cf-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Full size image preview"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            className="cf-lightbox-close"
            onClick={() => setLightbox(null)}
            aria-label="Close image preview"
          >
            <X size={20} />
          </button>
          <img src={lightbox.url} alt={lightbox.alt} onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
