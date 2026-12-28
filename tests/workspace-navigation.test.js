import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const app = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
const lab = fs.readFileSync(new URL('../src/features/lab/Lab.jsx', import.meta.url), 'utf8');
const community = fs.readFileSync(
  new URL('../src/features/community/Community.jsx', import.meta.url),
  'utf8',
);
test('Tools and launchpad have deep-linkable nested routes', () => {
  for (const route of ['tools/:tool', 'launchpad/:tool'])
    assert.ok(app.includes(`path="${route}"`));
  assert.match(lab, /useParams\(\)/);
  assert.match(lab, /publicMode\?'\/tools':'\/app\/tools'/);
});
test('All maker tools remain selectable from the student sidebar', () => {
  for (const feature of ['TOOL_NAV.map', 'LAUNCH_NAV.map', '/app/tools/', '/app/launchpad/'])
    assert.ok(app.includes(feature), feature);
});
test('Course overview includes real enrolled course lesson and progress sources', () => {
  assert.match(app, /list\('enrollments'/);
  assert.match(app, /list\('progress'/);
  assert.match(app, /d\.lessons\.filter\(l=>d\.courses/);
  assert.equal(app.match(/<LearningCard /g).length, 2);
  const card = fs.readFileSync(new URL('../src/LearningCard.jsx', import.meta.url), 'utf8');
  for (const action of ['Start course', 'Continue course', 'Review course', 'Open course'])
    assert.ok(card.includes(action));
});
test('Community is public at /community and embedded for logged-in learner', () => {
  assert.match(app, /path="\/community" element=\{<CommunityV2/);
  assert.match(app, /path="community" element=\{<CommunityV2/);
  assert.match(community, /embedded\s*=\s*false/);
  assert.doesNotMatch(community, /cf-community-top/);
  assert.match(community, /cf-rail-nav/);
});
test('Community upload allows images only (no video or audio)', () => {
  assert.match(community, /image\/jpeg/);
  assert.match(community, /image\/png/);
  assert.match(community, /image\/webp/);
  assert.match(community, /image\/gif/);
  assert.doesNotMatch(community, /video\/mp4|video\/webm|video\/quicktime|VIDEO_ACCEPT|<video\b/);
  assert.doesNotMatch(community, /audio\//);
});
