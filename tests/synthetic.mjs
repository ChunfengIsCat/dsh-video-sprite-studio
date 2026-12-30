export function blob(cx, cy, radius = 3, arm = null, noise = 0) {
  const sig = new Array(256).fill(0);
  let maxX = 0;
  let maxY = 0;
  let minX = 15;
  let minY = 15;
  const paint = (px, py, r) => {
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const d = Math.hypot(x - px, y - py);
        if (d <= r) sig[y * 16 + x] = 1;
      }
    }
  };
  paint(cx, cy, radius);
  if (arm) paint(arm[0], arm[1], 1.2);
  if (noise) {
    for (let i = 0; i < sig.length; i += 1) if (sig[i] > 0) sig[i] += Math.sin(i * 12.9898 + noise) * 0.004;
  }
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      if (sig[y * 16 + x] > 0.15) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        sumX += x; sumY += y; count += 1;
      }
    }
  }
  return {
    sig: sig.map((value) => Math.round(value * 1000) / 1000),
    bbox: [minX / 16, minY / 16, (maxX - minX + 1) / 16, (maxY - minY + 1) / 16],
    centroid: [sumX / count / 16, sumY / count / 16],
    coverage: sig.filter((v) => v > 0.15).length / 256,
  };
}

export function syntheticClip(fps = 8) {
  const frames = [];
  const push = (f, timeIndex) => frames.push({ index: frames.length, time: Number((timeIndex / fps).toFixed(3)), ...f });
  // Idle: subtle breathing jitter.
  for (let i = 0; i < 8; i += 1) push(blob(8, 8.2, 3.2, [8 + Math.sin(i * 0.8) * 0.08, 12], i), frames.length);
  // Walk: oscillating arm/leg with a clear periodic rhythm.
  for (let i = 0; i < 24; i += 1) {
    const phase = (i / 24) * Math.PI * 4;
    push(blob(8 + Math.sin(phase) * 0.35, 8.2 + Math.abs(Math.sin(phase)) * 0.25, 3.2, [8 + Math.sin(phase) * 3.2, 12 + Math.cos(phase) * 1.3]), frames.length);
  }
  // Pause long enough to separate two actions at 8 fps.
  for (let i = 0; i < 8; i += 1) push(blob(8, 8.2, 3.2, [8, 12], i + 40), frames.length);
  // Attack: single explosive motion.
  for (let i = 0; i < 7; i += 1) {
    const t = i / 6;
    const swing = Math.sin(Math.PI * t) ** 2;
    push(blob(8 - swing * 0.8, 8.2, 3.2, [8 + swing * 6.5, 12 - swing * 6.5]), frames.length);
  }
  // Settle.
  for (let i = 0; i < 8; i += 1) push(blob(8, 8.2, 3.2, [8, 12], i + 80), frames.length);
  return frames;
}
