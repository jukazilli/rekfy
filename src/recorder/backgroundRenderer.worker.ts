/**
 * Adapted from ScreenREC `apps/web/src/utils/backgroundRenderer.worker.ts`
 * SHA: f811128318f76f790695444880d1420d3b0aba69 (MIT License)
 *
 * Provides a background-safe render tick timer (not aggressively throttled
 * when the browser tab is hidden) plus clean shutdown.
 */

let tickInterval: ReturnType<typeof setInterval> | null = null;

function stopLoop(): void {
  if (tickInterval !== null) {
    clearInterval(tickInterval);
    tickInterval = null;
  }
}

self.onmessage = (event: MessageEvent<{ type: string; fps?: number }>) => {
  const { type, fps } = event.data;
  if (type === 'start') {
    stopLoop();
    const safeFps = Math.min(Math.max(fps ?? 24, 5), 60);
    tickInterval = setInterval(() => {
      self.postMessage({ type: 'tick' });
    }, Math.round(1000 / safeFps));
    self.postMessage({ type: 'started' });
  } else if (type === 'stop') {
    stopLoop();
    self.postMessage({ type: 'stopped' });
  }
};
