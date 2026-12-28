// Compare a tightly cropped study-media frame (without the toolbar) to a candidate.
// Input via stdin keeps account identifiers out of command history.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { viewerMark } from '../supabase/functions/_shared/viewer-mark.js';
import { tracePattern, phases, columns, rows } from '../src/integrations/frameio/trace.js';

const [uuid, suffix = ''] = readFileSync(0, 'utf8').trim().split(/\s+/);
if (
  !process.argv[2] ||
  !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(uuid) ||
  (suffix && !/^\d{4}$/.test(suffix))
) {
  throw Error(
    'Provide a cropped frame path and pipe a viewer UUID and optional four-digit suffix on stdin.',
  );
}
const { stdout, status } = spawnSync('ffmpeg', [
  '-v',
  'error',
  '-i',
  resolve(process.argv[2]),
  '-frames:v',
  '1',
  '-vf',
  `scale=${columns}:${rows}:flags=area`,
  '-pix_fmt',
  'gray',
  '-f',
  'rawvideo',
  'pipe:1',
]);
if (status || stdout?.length !== columns * rows) throw Error('Could not decode frame with ffmpeg.');
const label = viewerMark(uuid, suffix);
const scores = Array.from({ length: phases }, (_, phase) => {
  const pattern = tracePattern(label, phase);
  let sum = 0;
  for (let y = 0; y < rows; y += 2) {
    for (let x = 0; x < columns; x += 2) {
      const i = y * columns + x;
      const contrast = stdout[i] + stdout[i + columns + 1] - stdout[i + 1] - stdout[i + columns];
      sum += pattern[i] * Math.max(-5, Math.min(5, contrast));
    }
  }
  return Number((sum / ((columns * rows) / 4)).toFixed(3));
});
console.log('Relative contrast by phase', scores);
