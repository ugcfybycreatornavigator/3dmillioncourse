import { ToolStatus } from '../lab/ToolAccess';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Heart,
  IndianRupee,
  Layers3,
  LockKeyhole,
  MessageCircle,
  Repeat2,
} from 'lucide-react';
import { MarketingLink as Link } from './adapters';
import { db } from '../../lib';

type PreviewPost = {
  id: string;
  title: string;
  body: string;
  category: string;
  created_at: string;
  author_name: string;
  sample?: boolean;
  sampleComment?: {
    author: string;
    body: string;
  };
  sampleCounts?: {
    replies: number;
    reposts: number;
    likes: number;
  };
};

const FREE_TOOLS = [
  {
    name: 'Bento Builder',
    desc: 'Parametric 3D tray CAD with STL & 3MF export',
    href: '/tools/bento-builder',
    icon: Layers3,
  },
  {
    name: '3D Studio',
    desc: 'Inspect STL & OBJ models right in your browser',
    href: '/tools/studio',
    icon: Box,
  },
  {
    name: 'Print Cost',
    desc: 'Calculate material, power, margin & selling price',
    href: '/tools/print-cost',
    icon: IndianRupee,
  },
];

const SAMPLE_PREVIEW_POSTS: PreviewPost[] = [
  {
    id: 'sample-1',
    title: '',
    body: 'Comparing matte PLA vs PETG for desk organizers — anyone tested heat resistance near a laptop vent?',
    category: 'Questions',
    created_at: '2026-12-18T10:30:00Z',
    author_name: 'Aarav Mehta',
    sample: true,
    sampleComment: {
      author: 'Priya Nair',
      body: 'PETG holds up much better above 50°C. Slow down overhangs slightly and you still get a crisp finish.',
    },
    sampleCounts: { replies: 4, reposts: 2, likes: 11 },
  },
  {
    id: 'sample-2',
    title: '',
    body: 'Exported a custom 4×3 organizer from Bento Builder and ran my first test batch. Clean corners and zero warping.',
    category: 'Wins',
    created_at: '2026-12-17T16:15:00Z',
    author_name: 'Rohan Kulkarni',
    sample: true,
    sampleComment: {
      author: 'Neha Joshi',
      body: 'Looks sharp! Did you print on textured PEI straight or add a thin brim?',
    },
    sampleCounts: { replies: 3, reposts: 1, likes: 18 },
  },
];

function initialsOf(name: string) {
  return (
    String(name || 'CM')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'CM'
  );
}

function formatDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function getExcerpt(post: PreviewPost) {
  const title = (post.title || '').trim();
  const body = (post.body || '').trim();
  if (!body) return title;
  if (title && body.toLowerCase().startsWith(title.toLowerCase())) return body;
  return body;
}

export function PublicCommunitySection() {
  const [livePosts, setLivePosts] = useState<PreviewPost[]>([]);
  const [loading, setLoading] = useState(Boolean(db));

  useEffect(() => {
    if (!db) {
      setLoading(false);
      return;
    }
    let alive = true;
    db.rpc('community_preview')
      .then(({ data, error }) => {
        if (!alive) return;
        if (!error && Array.isArray(data)) setLivePosts((data as PreviewPost[]).slice(0, 2));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Show live public preview posts first; pad with labeled sample threads so the preview never looks sparse.
  const displayPosts: PreviewPost[] = (() => {
    const items: PreviewPost[] = [...livePosts];
    for (const sample of SAMPLE_PREVIEW_POSTS) {
      if (items.length >= 2) break;
      items.push(sample);
    }
    return items;
  })();

  return (
    <section
      className="sw5-sec sw5-dark sw5-pcom"
      id="public-community"
      aria-labelledby="public-community-heading"
    >
      <div className="sw5-w">
        <div className="sw5-pcom-head">
          <span className="sw5-pcom-pill">FREE ACCESS &middot; LOGIN ONLY</span>
          <h2 className="sw5-h2" id="public-community-heading">
            Explore the <span className="sw5-gold">Public Community</span> &amp; Free Tools.
          </h2>
          <p className="sw5-sub">
            Sign in free to post updates, ask questions, reply, and repost in the Public Community.
            The private Student Community inside the dashboard stays exclusive to enrolled members.
          </p>
        </div>

        <div className="sw5-pcom-grid">
          <aside className="sw5-pcom-tools" aria-label="Free 3D printing tools">
            <div className="sw5-pcom-panel-head">
              <span className="sw5-pcom-label">3 FREE TOOLS</span>
              <span className="sw5-pcom-tag">NO LOGIN REQUIRED</span>
            </div>

            <div className="sw5-pcom-tool-list">
              {FREE_TOOLS.map(({ name, desc, href, icon: Icon }) => (
                <Link key={href} href={href} className="sw5-pcom-tool">
                  <span className="sw5-pcom-tool-icon" aria-hidden="true">
                    <Icon size={19} />
                  </span>
                  <span className="sw5-pcom-tool-copy">
                    <strong>
                      {name} <ToolStatus id={href.split('/').pop()} />
                    </strong>
                    <small>{desc}</small>
                  </span>
                  <ArrowUpRight className="sw5-pcom-tool-arrow" size={16} aria-hidden="true" />
                </Link>
              ))}
            </div>

            <Link href="/tools" className="sw5-pcom-all-tools">
              <span>Browse all free tools</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </aside>

          <div className="sw5-pcom-feed">
            <div className="sw5-pcom-panel-head">
              <span className="sw5-pcom-label">
                <i className="sw5-pcom-dot" aria-hidden="true" />
                PUBLIC FEED
              </span>
              <span className="sw5-pcom-scope">
                <LockKeyhole size={12} aria-hidden="true" />
                Separate from Student Community
              </span>
            </div>

            {loading ? (
              <div className="sw5-pcom-posts" aria-busy="true">
                {[0, 1].map((idx) => (
                  <div className="sw5-pcom-post sw5-pcom-skel" key={idx}>
                    <span className="sw5-pcom-skel-line short" />
                    <span className="sw5-pcom-skel-line long" />
                    <span className="sw5-pcom-skel-line mid" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="sw5-pcom-posts">
                {displayPosts.map((post) => {
                  const author = post.author_name?.trim() || 'Community member';
                  const excerpt = getExcerpt(post);
                  return (
                    <article className="sw5-pcom-post" key={post.id}>
                      <div className="sw5-pcom-post-meta">
                        <span className="sw5-pcom-avatar" aria-hidden="true">
                          {initialsOf(author)}
                        </span>
                        <div className="sw5-pcom-author">
                          <strong>{author}</strong>
                          <small>
                            {post.sample ? 'Example' : formatDate(post.created_at)}
                            {post.category ? ` · ${post.category}` : ''}
                          </small>
                        </div>
                      </div>
                      <p className="sw5-pcom-excerpt">{excerpt}</p>
                      {post.sampleComment && (
                        <div className="sw5-pcom-reply">
                          <span className="sw5-pcom-reply-avatar" aria-hidden="true">
                            {initialsOf(post.sampleComment.author)}
                          </span>
                          <div className="sw5-pcom-reply-body">
                            <strong>{post.sampleComment.author}</strong>
                            <p>{post.sampleComment.body}</p>
                          </div>
                        </div>
                      )}
                      {post.sampleCounts && (
                        <div className="sw5-pcom-stats" aria-hidden="true">
                          <span>
                            <MessageCircle size={13} />
                            {post.sampleCounts.replies}
                          </span>
                          <span>
                            <Repeat2 size={14} />
                            {post.sampleCounts.reposts}
                          </span>
                          <span>
                            <Heart size={13} />
                            {post.sampleCounts.likes}
                          </span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            <div className="sw5-pcom-actions">
              <Link href="/community" className="sw5-pcom-cta">
                <span>Join Public Community</span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
              <Link href="/login?next=%2Fcommunity" className="sw5-pcom-ghost">
                <span>Sign in</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
