const HISTOGRAM_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30];

const escapeLabelValue = (value) =>
  String(value).replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/"/g, '\\"');

const serializeLabels = (labels = {}) => {
  const entries = Object.entries(labels);
  if (entries.length === 0) return "";
  entries.sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${k}="${escapeLabelValue(v)}"`).join(",")}}`;
};

const labelKey = (name, labels) => `${name}${serializeLabels(labels)}`;

class MetricsRegistry {
  constructor() {
    this.meta = new Map();
    this.counters = new Map();
    this.gauges = new Map();
    this.histograms = new Map();
    this.bootTime = Date.now();
  }

  register(name, type, help) {
    if (!this.meta.has(name)) {
      this.meta.set(name, { type, help });
    }
  }

  incCounter(name, labels = {}, delta = 1, help = "") {
    this.register(name, "counter", help || name);
    const key = labelKey(name, labels);
    const current = this.counters.get(key) || { name, labels, value: 0 };
    current.value += delta;
    this.counters.set(key, current);
  }

  setGauge(name, value, labels = {}, help = "") {
    this.register(name, "gauge", help || name);
    const key = labelKey(name, labels);
    this.gauges.set(key, { name, labels, value });
  }

  observeHistogram(name, value, labels = {}, buckets = HISTOGRAM_BUCKETS, help = "") {
    this.register(name, "histogram", help || name);
    const key = labelKey(name, labels);
    let entry = this.histograms.get(key);
    if (!entry) {
      entry = {
        name,
        labels,
        buckets: buckets.map((le) => ({ le, count: 0 })),
        count: 0,
        sum: 0,
      };
      this.histograms.set(key, entry);
    }

    for (const bucket of entry.buckets) {
      if (value <= bucket.le) {
        bucket.count += 1;
      }
    }
    entry.count += 1;
    entry.sum += value;
  }

  render() {
    const lines = [];
    const uptimeSeconds = (Date.now() - this.bootTime) / 1000;
    const mem = process.memoryUsage();

    this.setGauge("process_uptime_seconds", uptimeSeconds, {}, "Process uptime in seconds");
    this.setGauge("process_resident_memory_bytes", mem.rss, {}, "Resident memory size in bytes");
    this.setGauge("nodejs_heap_used_bytes", mem.heapUsed, {}, "V8 heap used in bytes");

    const emittedMeta = new Set();
    const emitHeader = (name) => {
      if (emittedMeta.has(name)) return;
      const info = this.meta.get(name);
      if (!info) return;
      lines.push(`# HELP ${name} ${info.help}`);
      lines.push(`# TYPE ${name} ${info.type}`);
      emittedMeta.add(name);
    };

    for (const { name, labels, value } of this.counters.values()) {
      emitHeader(name);
      lines.push(`${name}${serializeLabels(labels)} ${value}`);
    }

    for (const { name, labels, value } of this.gauges.values()) {
      emitHeader(name);
      lines.push(`${name}${serializeLabels(labels)} ${value}`);
    }

    for (const { name, labels, buckets, count, sum } of this.histograms.values()) {
      emitHeader(name);
      for (const bucket of buckets) {
        lines.push(`${name}_bucket${serializeLabels({ ...labels, le: bucket.le })} ${bucket.count}`);
      }
      lines.push(`${name}_bucket${serializeLabels({ ...labels, le: "+Inf" })} ${count}`);
      lines.push(`${name}_sum${serializeLabels(labels)} ${sum}`);
      lines.push(`${name}_count${serializeLabels(labels)} ${count}`);
    }

    return `${lines.join("\n")}\n`;
  }

  reset() {
    this.counters.clear();
    this.gauges.clear();
    this.histograms.clear();
  }
}

export const metrics = new MetricsRegistry();

export default metrics;
