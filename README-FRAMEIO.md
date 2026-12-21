# 3dmillionaire — Frame.io Share Link Edition (18 December 2026)

## What's implemented
- Preserves existing React/Supabase courses, guest Razorpay commerce, Supabase Auth, CRM, SMTP/TurboDev adapters and Electron studio.
- Removes Mux controls from the lesson editor/player and retires Mux Edge Function upload/playback/webhooks (HTTP 410). Historical Mux database fields remain for non-destructive migration.
- Admin pastes a **Frame.io hosted Share Link** in a saved lesson; this link is validated and stored in a separate no-client-SELECT table.
- The lesson opens the Frame.io viewer in a sandboxed iframe after the Edge Function checks enrollment, course publication and lesson prerequisites. Short links resolve server-side to a validated review URL.
- Completion uses an opening timestamp plus elapsed-time gate, not Frame.io watch telemetry. This **does not prove** that the student watched the content.
- Course publishing requires a linked video for each lesson.

## Setup (Supabase project with existing 3dmillionaire migrations)
1. Back up production database. Deploy the updated frontend (build requires compatible Node/npm dependencies).
2. Apply `supabase/migrations/202612180003_frameio_links.sql` after migration `202612180002_core_hardening.sql`. Do NOT re-run `schema.sql` on an existing production database.
3. Deploy `supabase/functions/frameio-link` **with JWT verification enabled** (default). Also deploy `mux-media` and `mux-webhook` retired handlers or remove their deployments to stop old Mux access.
4. Ensure `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` work. Edge needs existing `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (server-only).
5. Sign in as an admin → Courses → Curriculum → save/create lesson → paste Frame.io Share URL → Save Frame.io link. In Frame.io, manually set **Downloads OFF**, share access (invite-only or passphrase where supported), expiry and watermark where provisioned. Do not paste an internal asset URL or raw file download URL.
6. Publish after attaching the links. Check Play lesson, the viewer controls, fullscreen and completion with an enrolled account.
7. Check permissions with an unenrolled user and a sequentially locked lesson. Test a share password/invite from a separate user account.

### Frame.io itself
Frame.io V4 share URLs often look like `https://f.io/<share-id>`. Other supported hostnames: `frame.io`, `app.frame.io`, `next.frame.io`. No Frame.io API token is required for this manual-link integration. The `frameio-link` Edge Function requires Supabase service-role access to protected metadata.

**Important privacy limitation:** The embedded viewer follows Frame.io permissions. Disable Frame.io commenting on the share when using moderated course questions. After a URL has been delivered it can potentially be forwarded, and disabling Frame.io download controls **cannot guarantee** the original video will never be captured, screenshotted, recorded, or extracted. Frame.io shares are not guaranteed to be iframe-embeddable. You must independently set Frame.io account permissions and review the actual account tier. 3dmillionaire cannot revoke an already copied share URL; revoke/change the underlying Frame.io share if leaked. Invite-only and passphrase restrictions are managed by Frame.io; membership in 3dmillionaire alone does not restrict usage of an already-copied public share URL.

## Limitations
- See README-FRAMEIO-INLINE.md for direct video playback using V4 file IDs.
- No third-party Frame.io watch-time verification. Elapsed time after opening is only a weak anti-skip gate.
- No DRM guarantees or universal screen-recording protection.
- Apply supabase/migrations/202612210001_lesson_questions.sql for the course Q&A. Admins can answer privately or share both question and answer with the lesson. Shared entries omit the profile name. Review free text for personal details before publishing.
- Existing advanced LMS incomplete features, historical payment adapters and production build verification are not claimed complete.

## Test
`npm ci && npm test && npm run build`

See `TEST-RESULTS-FRAMEIO.md` for locally executed test numbers and pending integration cases.
