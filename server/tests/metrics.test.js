import { describe, it, expect, beforeEach } from "vitest";
import metrics from "../src/utils/metrics.js";

describe("MetricsRegistry", () => {
  beforeEach(() => metrics.reset());

  it("renders counters, gauges, and histograms in Prometheus format", () => {
    metrics.incCounter("jobs_total", { status: "completed" }, 2, "Jobs processed");
    metrics.setGauge("queue_depth", 7, { queue: "review_queue" }, "Current queue depth");
    metrics.observeHistogram("job_duration_seconds", 0.3, { queue: "review_queue" });

    const output = metrics.render();
    expect(output).toContain("# TYPE jobs_total counter");
    expect(output).toContain('jobs_total{status="completed"} 2');
    expect(output).toContain('queue_depth{queue="review_queue"} 7');
    expect(output).toContain('job_duration_seconds_bucket{le="0.5",queue="review_queue"} 1');
    expect(output).toContain('job_duration_seconds_bucket{le="+Inf",queue="review_queue"} 1');
    expect(output).toContain('job_duration_seconds_count{queue="review_queue"} 1');
  });
});
