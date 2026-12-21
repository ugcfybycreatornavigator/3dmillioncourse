// A reproducible texture for comparing a capture with a candidate viewer.
// This is a visual deterrent, not authentication or proof of authorship.
export const phases = 5;
export const columns = 96;
export const rows = 54;

export function tracePattern(label, phase) {
  let seed = 2166136261;
  for (const c of label + '/' + phase) {
    seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  }
  const cells = new Int8Array(columns * rows);
  for (let y = 0; y < rows; y += 2) {
    for (let x = 0; x < columns; x += 2) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const sign = seed < 0 ? -1 : 1;
      const i = y * columns + x;
      // Opposing diagonals cancel much of the underlying brightness gradient.
      cells[i] = cells[i + columns + 1] = sign;
      cells[i + 1] = cells[i + columns] = -sign;
    }
  }
  return cells;
}
