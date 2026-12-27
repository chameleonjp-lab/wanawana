export interface MatchPerformanceReport {
  readonly frameSamples: number;
  readonly frameP95Ms: number | null;
  readonly frameP99Ms: number | null;
  readonly frameMaxMs: number | null;
  readonly frameOver20Ms: number;
  readonly frameOver34Ms: number;
  readonly frameOver67Ms: number;
  readonly frameOver100Ms: number;
  readonly frameOver150Ms: number;
  readonly inputSamples: number;
  readonly inputP95Ms: number | null;
  readonly inputMaxMs: number | null;
}

function percentile(values: readonly number[], rank: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * rank) - 1));
  return sorted[index];
}

function countFrameThresholds(values: readonly number[]) {
  return values.reduce((counts, value) => {
    if (value > 20) counts.over20 += 1;
    if (value > 34) counts.over34 += 1;
    if (value > 67) counts.over67 += 1;
    if (value >= 100) counts.over100 += 1;
    if (value >= 150) counts.over150 += 1;
    return counts;
  }, { over20: 0, over34: 0, over67: 0, over100: 0, over150: 0 });
}

function maxValue(values: readonly number[]): number | null {
  return values.length === 0 ? null : Math.max(...values);
}

export class MatchPerformanceMonitor {
  private active = false;
  private frameIntervals: number[] = [];
  private inputLatencies: number[] = [];
  private lastFrameTimestamp: number | null = null;
  private pendingInputTimestamp: number | null = null;

  public start(): void {
    this.active = true;
    this.frameIntervals = [];
    this.inputLatencies = [];
    this.lastFrameTimestamp = null;
    this.pendingInputTimestamp = null;
  }

  public reset(): void {
    this.active = false;
    this.frameIntervals = [];
    this.inputLatencies = [];
    this.lastFrameTimestamp = null;
    this.pendingInputTimestamp = null;
  }

  public startFrameSegment(): void {
    if (!this.active) return;
    this.lastFrameTimestamp = null;
    this.pendingInputTimestamp = null;
  }

  public markInput(timestamp: number): void {
    if (!this.active || !Number.isFinite(timestamp)) return;
    if (this.pendingInputTimestamp === null) this.pendingInputTimestamp = timestamp;
  }

  public recordFrame(timestamp: number): void {
    if (!this.active || !Number.isFinite(timestamp)) return;
    if (this.lastFrameTimestamp !== null) {
      const interval = timestamp - this.lastFrameTimestamp;
      if (interval >= 0 && Number.isFinite(interval)) this.frameIntervals.push(interval);
    }
    this.lastFrameTimestamp = timestamp;
    if (this.pendingInputTimestamp !== null) {
      const latency = timestamp - this.pendingInputTimestamp;
      if (latency >= 0 && Number.isFinite(latency)) this.inputLatencies.push(latency);
      this.pendingInputTimestamp = null;
    }
  }

  public finish(): MatchPerformanceReport {
    const report = this.snapshot();
    this.active = false;
    this.lastFrameTimestamp = null;
    this.pendingInputTimestamp = null;
    return report;
  }

  public snapshot(): MatchPerformanceReport {
    const frameSamples = this.frameIntervals.length;
    const frameP95Ms = percentile(this.frameIntervals, 0.95);
    const frameP99Ms = percentile(this.frameIntervals, 0.99);
    const frameMaxMs = maxValue(this.frameIntervals);
    const frameThresholds = countFrameThresholds(this.frameIntervals);
    return {
      frameSamples,
      frameP95Ms,
      frameP99Ms,
      frameMaxMs,
      frameOver20Ms: frameThresholds.over20,
      frameOver34Ms: frameThresholds.over34,
      frameOver67Ms: frameThresholds.over67,
      frameOver100Ms: frameThresholds.over100,
      frameOver150Ms: frameThresholds.over150,
      inputSamples: this.inputLatencies.length,
      inputP95Ms: percentile(this.inputLatencies, 0.95),
      inputMaxMs: maxValue(this.inputLatencies),
    };
  }
}
