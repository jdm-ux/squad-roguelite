/** Rolling frame statistics. */
export class PerfMeter {
  private readonly frames = new Float32Array(180);
  private n = 0;
  private cpu = 0;
  private logic = 0;

  frame(ms: number): void {
    this.frames[this.n++ % this.frames.length] = ms;
  }
  /** Main-thread time of one frame: logic, scene and draw submission. */
  cpuFrame(ms: number): void { this.cpu += (ms - this.cpu) * 0.05; }
  logicStep(ms: number): void { this.logic += (ms - this.logic) * 0.05; }

  read(): { fps: number; p99: number; cpu: number; logic: number } {
    const { fps, p99 } = summarize(this.frames.slice(0, Math.min(this.n, this.frames.length)));
    return { fps, p99, cpu: this.cpu, logic: this.logic };
  }
}

export function summarize(frames: ArrayLike<number>): { fps: number; p99: number } {
  if (!frames.length) return { fps: 0, p99: 0 };
  const sorted = Array.from(frames).sort((a, b) => a - b);
  const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  return { fps: 1000 / avg, p99: sorted[Math.floor((sorted.length - 1) * 0.99)]! };
}
