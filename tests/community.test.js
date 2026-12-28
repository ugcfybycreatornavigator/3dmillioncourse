import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const baseMigration = fs.readFileSync(
  new URL('../supabase/migrations/202612180005_public_community.sql', import.meta.url),
  'utf8',
);
const accessMigration = fs.readFileSync(
  new URL(
    '../supabase/migrations/202612190002_community_open_auth_and_reposts.sql',
    import.meta.url,
  ),
  'utf8',
);
const imageOnlyMigration = fs.readFileSync(
  new URL('../supabase/migrations/202612190003_community_images_only.sql', import.meta.url),
  'utf8',
);
const scopeMigration = fs.readFileSync(
  new URL('../supabase/migrations/202612190004_public_vs_dashboard_community.sql', import.meta.url),
  'utf8',
);
const src = fs.readFileSync(
  new URL('../src/features/community/Community.jsx', import.meta.url),
  'utf8',
);
const landingSection = fs.readFileSync(
  new URL('../src/features/marketing/PublicCommunitySection.tsx', import.meta.url),
  'utf8',
);
const landing = fs.readFileSync(
  new URL('../src/features/marketing/CourseLandingPage.tsx', import.meta.url),
  'utf8',
);
const app = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
test('public /community route and embedded learner community both exist', () => {
  assert.match(app, /path="\/community" element=\{<CommunityV2/);
  assert.match(app, /scope="public"/);
  assert.match(app, /path="community" element=\{<CommunityV2 user=\{user\}/);
  assert.match(app, /scope="dashboard"/);
});
test('anonymous preview RPC is hard-limited to two public non-announcement posts', () => {
  assert.match(scopeMigration, /function public\.community_preview\(\)/);
  assert.match(scopeMigration, /p\.scope = 'public'/);
  assert.match(scopeMigration, /p\.category <> 'Announcements'/);
  assert.match(scopeMigration, /order by p\.created_at desc, p\.id desc\s+limit 2;/);
  assert.match(
    scopeMigration,
    /grant execute on function public\.community_preview\(\) to anon, authenticated;/,
  );
});
test('public community allows signed-in users while dashboard community stays paid/admin only', () => {
  assert.match(scopeMigration, /has_public_community_access\(\)/);
  assert.match(scopeMigration, /has_dashboard_community_access\(\)/);
  assert.match(scopeMigration, /join public\.courses c on c\.id = e\.course_id/);
  assert.match(scopeMigration, /and c\.price > 0/);
  assert.match(
    scopeMigration,
    /scope = 'dashboard' and public\.has_dashboard_community_access\(\)/,
  );
  assert.match(
    scopeMigration,
    /revoke all on function public\.has_dashboard_community_access\(\) from public, anon;/,
  );
  assert.match(accessMigration, /create table if not exists public\.reposts/);
  assert.match(accessMigration, /alter table public\.reposts enable row level security;/);
  assert.match(scopeMigration, /category <> 'Announcements' or public\.is_admin\(\)/);
});
test('posts and comments remain gated behind scope checks and lesson rules', () => {
  assert.match(scopeMigration, /posts_read on public\.posts/);
  assert.match(scopeMigration, /comments_read on public\.comments/);
  assert.match(scopeMigration, /comments_create on public\.comments/);
  assert.match(scopeMigration, /lesson_id is not null\s+and public\.can_open_lesson\(lesson_id\)/);
  assert.match(scopeMigration, /community_images_select on storage\.objects/);
});
test('private uploads allow images only and block video and audio at DB and Storage level', () => {
  assert.match(imageOnlyMigration, /public\s*=\s*false/);
  assert.match(imageOnlyMigration, /'image\/jpeg'/);
  assert.match(imageOnlyMigration, /'image\/png'/);
  assert.match(imageOnlyMigration, /'image\/webp'/);
  assert.match(imageOnlyMigration, /'image\/gif'/);
  assert.doesNotMatch(imageOnlyMigration, /video\/(mp4|webm|quicktime)/);
  assert.doesNotMatch(imageOnlyMigration, /audio\//);
  assert.match(imageOnlyMigration, /check\s*\(video_path is null\)/);
  assert.match(imageOnlyMigration, /Video uploads are not allowed/);
  assert.match(baseMigration, /storage\.foldername\(name\)/);
});
test('post media uses signed URLs, never public bucket URLs', () => {
  assert.match(src, /createSignedUrls\(paths,\s*SIGNED_TTL\)/);
  assert.doesNotMatch(src, /getPublicUrl\(/);
  assert.match(scopeMigration, /where p\.image_path = objects\.name/);
});
test('community input supports text, image, like, comment, and reshare without video or audio uploads', () => {
  assert.match(src, /accept=\{IMAGE_ACCEPT\}/);
  assert.match(src, /toggleRepost/);
  assert.match(src, /from\('reposts'\)/);
  assert.doesNotMatch(src, /VIDEO_ACCEPT|VIDEO_TYPES|videoInputRef|<video\b/);
  assert.doesNotMatch(src, /accept="video/);
  assert.doesNotMatch(src, /accept="audio/);
  assert.doesNotMatch(src, /audio\//);
});
test('public community and landing section expose all 3 free tools on the left', () => {
  assert.match(landing, /<PublicCommunitySection \/>/);
  for (const tool of ['/tools/bento-builder', '/tools/studio', '/tools/print-cost']) {
    assert.ok(src.includes(tool), `Community.jsx missing ${tool}`);
    assert.ok(landingSection.includes(tool), `PublicCommunitySection.tsx missing ${tool}`);
  }
  assert.match(landingSection, /db\.rpc\('community_preview'\)/);
  assert.match(landingSection, /\/login\?next=%2Fcommunity/);
  assert.match(src, /cf-tools-rail/);
  assert.doesNotMatch(src, /cf-community-top/);
});
test('paid dashboard community strictly isolates posts, comments, likes, reposts, and starter threads', () => {
  assert.match(src, /const includeStarters = !isDashboardScope && !isAnnouncements;/);
  assert.match(
    src,
    /isDashboardScope \? Promise\.resolve\(\{ data: \[\], error: null \}\) : db\.rpc\('community_preview'\)/,
  );
  assert.match(src, /const postIds = postRows\.map\(\(post\) => post\.id\);/);
  assert.match(src, /from\('likes'\)\.select\('user_id,post_id'\)\.in\('post_id', postIds\)/);
  assert.match(
    src,
    /from\('reposts'\)\s*\.select\('user_id,post_id,created_at'\)\s*\.in\('post_id', postIds\)/,
  );
  assert.match(
    src,
    /from\('comments'\)\s*\.select\('id,user_id,post_id,body,created_at'\)\s*\.in\('post_id', postIds\)/,
  );
  assert.match(
    src,
    /isDashboardScope \? '\/app\/community' : isAnnouncements \? '\/app\/announcements' : '\/community'/,
  );
  assert.match(src, /!checking && isPreview && !isDashboardScope/);
});
