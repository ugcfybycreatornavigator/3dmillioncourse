import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {frameFileId} from '../src/integrations/frameio/links.js';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const id='93e4079d-0a8a-4bf3-96cd-e6a03c465e5e';
test('accept V4 File UUID',()=>assert.equal(frameFileId(id),id));
test('accept Frame.io asset URL with UUID',()=>assert.equal(frameFileId('https://next.frame.io/projects/folder/files/'+id),id));
for(const value of ['https://f.io/aBcd','https://frame.io/share/foo','https://evil.com/files/'+id,'http://next.frame.io/files/'+id,'javascript:alert(1)','https://next.frame.io/files/not-a-uuid'])test('reject non-embeddable URL '+value,()=>assert.throws(()=>frameFileId(value)));
test('backend requires server credentials and enrollment',()=>{const s=read('../supabase/functions/frameio-link/index.ts');assert.match(s,/FRAMEIO_ACCESS_TOKEN/);assert.match(s,/frameio_user_can_open/);assert.match(s,/frameio_register_open/);assert.match(s,/media_links.original/);assert.match(s,/inline_url/)});
test('student watches within 3dmillionaire instead of new tab',()=>{const s=read('../src/main.jsx');assert.match(s,/<InlineFramePlayer/);assert.match(s,/<video key=\{asset.url\}/);assert.doesNotMatch(s,/window.open\('about:blank'/)});
test('never presents embedded video as DRM',()=>{const s=read('../src/Builder.jsx');assert.match(s,/not DRM-protected/i)});
test('private file id storage remains RLS protected',()=>{const s=read('../supabase/migrations/202612180003_frameio_links.sql');assert.match(s,/REVOKE ALL ON public.frameio_lesson_links FROM anon,authenticated/)});
import {normalizeFrameShare} from '../src/integrations/frameio/links.js';
test('share URLs retain their case and selected video',()=>{
 for(const url of ['https://f.io/yrwl_sB8','https://next.frame.io/share/'+id+'/view/'+id])
  assert.equal(normalizeFrameShare(' '+url+' '),url);
 for(const url of ['https://f.io.example.org/yrwl_sB8','https://f.io@evil.com/yrwl_sB8','http://f.io/yrwl_sB8','https://f.io/foo/bar'])
  assert.throws(()=>normalizeFrameShare(url));
});
