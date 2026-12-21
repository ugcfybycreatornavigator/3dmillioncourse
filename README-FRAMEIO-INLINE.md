# 3dmillionaire — Frame.io V4 Inline Player

## What works
For V4 file IDs the 3dmillionaire lesson page renders its own `<video>` element. Frame.io comments and asset metadata are not part of this player, and no tab opens. Admin enters a Frame.io **V4 File ID (UUID)**, or a Frame.io file URL with UUID. The server resolves a temporary original `inline_url` from Frame.io V4 API only after course enrollment/prerequisite authorization.

## File playback and review links
`https://f.io/...` review/share links cannot be converted to an embeddable video. The lesson embeds the Frame.io review viewer for compatible shares. Frame.io controls its sidebar, comments and permissions. The native video player requires a file ID. To use this workflow, select the file within a Frame.io V4 workspace and copy its file ID, or paste a V4 file URL that includes the UUID. The Frame.io account must enable API access.

## Environment and deployment
Set Supabase function secrets `FRAMEIO_ACCOUNT_ID` (UUID), `FRAMEIO_ACCESS_TOKEN` (Adobe IMS OAuth bearer access token), plus existing Supabase keys. The token must be valid and refreshed/rotated according to Adobe's OAuth setup; a static expired token will break playback. Deploy `supabase/functions/frameio-link` after applying existing Frame.io SQL migration. The Edge Function uses `GET https://api.frame.io/v4/accounts/{account_id}/files/{file_id}?include=media_links.original` and returns only `media_links.original.inline_url`. Only Frame.io-processed `ready` files are accepted.

## Security disclosure
These media URLs are signed and temporary, but browser network tools can retrieve/copy them. Hiding HTML5 download and remote playback controls is not DRM or download prevention. Screenshots/screen-sharing/recording cannot be reliably blocked. The link can leak after authentication; do not claim Frame.io share permission controls govern this API-generated file rendition. Server-side OAuth token stays in Supabase secrets. User-specific video access is checked before each new URL issue.

## Testing
`npm test` runs local unit and static regression tests. Live API media playback requires Frame.io OAuth credentials, a processed video asset and actual Supabase deployment. Cross-device playback and CORS need live validation.

## Viewer watermark
The playback function supplies a numeric account reference and, when available, the final four digits of a confirmed phone or the course payment contact. Apply the lesson watermark migration before deploying the playback function. The reference is the first ten hexadecimal digits of the account UUID converted to decimal and padded to at least twelve digits. Use it to narrow an investigation, and corroborate any match. Neither the reference nor a screenshot proves who recorded a video.

The player draws a low-contrast canvas texture derived from the reference. It contains no readable account text. The texture changes every eleven seconds. The course fullscreen control keeps it above the player. The underlying Frame.io file and separately opened reviews contain no texture. Removing the overlay, cropping, compression or filming the screen can make the trace unusable.

For an internal comparison, crop a frame precisely to the entire study-media rectangle, including any embedded viewer panels and excluding the course toolbar. Run `node scripts/check-viewer-trace.mjs frame.png` with ffmpeg installed. Supply the candidate account UUID and the optional four-digit suffix used at playback on standard input, then EOF. Do not supply a full phone number. Compare the five relative contrast scores against unrelated candidates across multiple frames. A consistent positive peak for the same phase during a single interval supports further review. There is no calibrated match threshold. The texture can be removed or forged and scores alone must never decide an account action.
