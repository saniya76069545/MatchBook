import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";
import HistoricalBenchmarkComparison from "./HistoricalBenchmarkComparison";
import "./PerformanceDashboard.css";

const INPUT_SIZES = [
  { events: 10000, label: "10k" },
  { events: 50000, label: "50k" },
  { events: 100000, label: "100k" },
  { events: 500000, label: "500k" },
  { events: 1000000, label: "1M" },
];

const NAIVE_COLOR = "#ea580c";
const OPTIMIZED_COLOR = "#2563eb";
const SPEEDUP_COLOR = "#0f766e";

function formatNumber(value, decimals = 0) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatCompact(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  if (Math.abs(value) >= 100) return value.toFixed(0);
  if (Math.abs(value) >= 10) return value.toFixed(1);
  return value.toFixed(2);
}

function formatDurationMs(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) {
    return "—";
  }
  if (ms >= 60_000) {
    return `${(ms / 60_000).toFixed(2)} min (${formatNumber(ms, 1)} ms)`;
  }
  if (ms >= 1_000) {
    return `${(ms / 1_000).toFixed(2)} s (${formatNumber(ms, 1)} ms)`;
  }
  return `${formatNumber(ms, 2)} ms`;
}

function formatTimestamp(isoString) {
  if (!isoString) return "Unavailable";
  const date = new Date(isoString);
  return Number.isNaN(date.getTime()) ? isoString : date.toLocaleString();
}

function computeBarHeight(value, maxValue, plotHeight, useLogScale) {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  if (maxValue <= 0) return 0;

  if (useLogScale) {
    const minExp = 0; // log10(1)
    const adjustedVal = Math.max(value, 0.1);
    const adjustedMax = Math.max(maxValue, 1);
    const logMin = Math.min(minExp, Math.log10(adjustedVal));
    const logMax = Math.log10(adjustedMax * 1.25);
    const ratio = (Math.log10(adjustedVal) - logMin) / Math.max(logMax - logMin, 0.0001);
    return Math.max(4, Math.min(plotHeight, ratio * plotHeight));
  }

  return Math.max(2, Math.min(plotHeight, (value / maxValue) * plotHeight));
}

function GroupedBarChart({
  title,
  subtitle,
  data,
  unit,
  allowLogScale = true,
  defaultLogScale = false,
  formatValue = (v) => `${formatNumber(v, v >= 100 ? 0 : 2)} ${unit}`.trim(),
}) {
  const [useLogScale, setUseLogScale] = useState(defaultLogScale);
  const [hovered, setHovered] = useState(null);

  const width = 560;
  const height = 270;
  const margin = { top: 24, right: 20, bottom: 48, left: 68 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const maxValue = useMemo(() => {
    const values = data.flatMap((d) => [d.naive, d.optimized]).filter((v) => v > 0);
    return values.length ? Math.max(...values) : 1;
  }, [data]);

  const ticks = useMemo(() => {
    if (useLogScale) {
      const minVal = Math.min(
        ...data.flatMap((d) => [d.naive, d.optimized]).filter((v) => v > 0),
        1
      );
      const startPow = Math.floor(Math.log10(Math.max(minVal, 0.1)));
      const endPow = Math.ceil(Math.log10(Math.max(maxValue, 1)));
      const result = [];
      for (let p = startPow; p <= endPow; p += 1) {
        const val = 10 ** p;
        const y = plotH - computeBarHeight(val, maxValue, plotH, true);
        result.push({ val, y });
      }
      return result.slice(-6);
    }
    return [0, 0.25, 0.5, 0.75, 1].map((frac) => ({
      val: maxValue * frac,
      y: plotH * (1 - frac),
    }));
  }, [data, maxValue, plotH, useLogScale]);

  const groupWidth = data.length > 0 ? plotW / data.length : plotW;
  const barWidth = Math.min(34, Math.max(12, groupWidth * 0.28));
  const barGap = 6;

  if (!data.length) {
    return (
      <div className="pd-chart-card">
        <div className="pd-chart-header">
          <div>
            <h3>{title}</h3>
            {subtitle && <p className="pd-chart-subtitle">{subtitle}</p>}
          </div>
        </div>
        <div className="pd-chart-empty">Not measured yet — no data available.</div>
      </div>
    );
  }

  return (
    <div className="pd-chart-card">
      <div className="pd-chart-header">
        <div>
          <h3>{title}</h3>
          {subtitle && <p className="pd-chart-subtitle">{subtitle}</p>}
        </div>
        <div className="pd-chart-controls">
          <div className="pd-legend">
            <span>
              <i style={{ background: NAIVE_COLOR }} /> Naive
            </span>
            <span>
              <i style={{ background: OPTIMIZED_COLOR }} /> Optimized
            </span>
          </div>
          {allowLogScale && (
            <div className="pd-scale-toggle" role="group" aria-label="Scale mode">
              <button
                type="button"
                className={!useLogScale ? "active" : ""}
                onClick={() => setUseLogScale(false)}
              >
                Linear
              </button>
              <button
                type="button"
                className={useLogScale ? "active" : ""}
                onClick={() => setUseLogScale(true)}
              >
                Log
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="pd-chart-wrapper">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="pd-svg"
          role="img"
          aria-label={title}
        >
          <g transform={`translate(${margin.left}, ${margin.top})`}>
            {ticks.map((tick, idx) => (
              <g key={`${tick.val}-${idx}`}>
                <line
                  x1={0}
                  x2={plotW}
                  y1={tick.y}
                  y2={tick.y}
                  className="pd-grid-line"
                />
                <text
                  x={-10}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="pd-axis-text"
                >
                  {formatCompact(tick.val)}
                </text>
              </g>
            ))}

            <line x1={0} x2={plotW} y1={plotH} y2={plotH} className="pd-axis-line" />

            {data.map((group, index) => {
              const centerX = index * groupWidth + groupWidth / 2;
              const naiveH = computeBarHeight(group.naive, maxValue, plotH, useLogScale);
              const optH = computeBarHeight(group.optimized, maxValue, plotH, useLogScale);
              const naiveX = centerX - barWidth - barGap / 2;
              const optX = centerX + barGap / 2;
              const isActive = hovered?.label === group.label;

              return (
                <g
                  key={group.label}
                  className="pd-bar-group"
                  onMouseEnter={() => setHovered(group)}
                  onMouseLeave={() => setHovered(null)}
                >
                  <rect
                    x={index * groupWidth + 4}
                    y={0}
                    width={Math.max(0, groupWidth - 8)}
                    height={plotH}
                    fill={isActive ? "rgba(37, 99, 235, 0.06)" : "transparent"}
                    rx={6}
                  />
                  <rect
                    x={naiveX}
                    y={plotH - naiveH}
                    width={barWidth}
                    height={naiveH}
                    fill={NAIVE_COLOR}
                    rx={4}
                    className="pd-bar"
                  >
                    <title>{`${group.label} — Naive: ${formatValue(group.naive)}`}</title>
                  </rect>
                  <rect
                    x={optX}
                    y={plotH - optH}
                    width={barWidth}
                    height={optH}
                    fill={OPTIMIZED_COLOR}
                    rx={4}
                    className="pd-bar"
                  >
                    <title>{`${group.label} — Optimized: ${formatValue(group.optimized)}`}</title>
                  </rect>
                  <text
                    x={centerX}
                    y={plotH + 20}
                    textAnchor="middle"
                    className="pd-axis-label"
                  >
                    {group.label}
                  </text>
                  {group.sublabel && (
                    <text
                      x={centerX}
                      y={plotH + 35}
                      textAnchor="middle"
                      className="pd-axis-sublabel"
                    >
                      {group.sublabel}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {hovered && (
          <div className="pd-tooltip">
            <strong>{hovered.label}</strong>
            <div>
              <span className="pd-dot" style={{ background: NAIVE_COLOR }} />
              Naive: <b>{formatValue(hovered.naive)}</b>
            </div>
            <div>
              <span className="pd-dot" style={{ background: OPTIMIZED_COLOR }} />
              Optimized: <b>{formatValue(hovered.optimized)}</b>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SpeedupTrendChart({ comparisons }) {
  const [hovered, setHovered] = useState(null);
  const measured = comparisons.filter(
    (c) => c.complete && c.speedupMultiplier !== null && c.speedupMultiplier > 0
  );

  const width = 560;
  const height = 270;
  const margin = { top: 28, right: 32, bottom: 46, left: 64 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  if (!measured.length) {
    return (
      <div className="pd-chart-card">
        <div className="pd-chart-header">
          <div>
            <h3>Speedup Scaling Trend</h3>
            <p className="pd-chart-subtitle">Optimized speedup multiplier (log scale)</p>
          </div>
        </div>
        <div className="pd-chart-empty">Not measured yet — no speedup data available.</div>
      </div>
    );
  }

  const maxSpeedup = Math.max(...measured.map((m) => m.speedupMultiplier), 1);
  const points = measured.map((m, idx) => {
    const x =
      measured.length === 1
        ? plotW / 2
        : (idx / (measured.length - 1)) * plotW;
    const y = plotH - computeBarHeight(m.speedupMultiplier, maxSpeedup, plotH, true);
    const labelObj = INPUT_SIZES.find((s) => s.events === m.events);
    return {
      x,
      y,
      label: labelObj ? labelObj.label : formatCompact(m.events),
      events: m.events,
      speedup: m.speedupMultiplier,
      percent: m.speedupPercent,
    };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(" ");
  const areaPoints = `0,${plotH} ${polylinePoints} ${points[points.length - 1].x},${plotH}`;

  const tickValues = [1, 10, 100, 1000, 10000].filter(
    (v) => v <= Math.max(100, maxSpeedup * 2)
  );

  return (
    <div className="pd-chart-card">
      <div className="pd-chart-header">
        <div>
          <h3>Speedup Scaling Trend</h3>
          <p className="pd-chart-subtitle">
            Naive time / Optimized time across input sizes (log scale)
          </p>
        </div>
      </div>

      <div className="pd-chart-wrapper">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="pd-svg"
          role="img"
          aria-label="Speedup Scaling Trend"
        >
          <g transform={`translate(${margin.left}, ${margin.top})`}>
            {tickValues.map((val) => {
              const y = plotH - computeBarHeight(val, maxSpeedup, plotH, true);
              return (
                <g key={val}>
                  <line x1={0} x2={plotW} y1={y} y2={y} className="pd-grid-line" />
                  <text x={-10} y={y + 4} textAnchor="end" className="pd-axis-text">
                    {val}x
                  </text>
                </g>
              );
            })}

            <line x1={0} x2={plotW} y1={plotH} y2={plotH} className="pd-axis-line" />

            {points.length > 1 && (
              <>
                <polygon
                  points={areaPoints}
                  fill="rgba(15, 118, 110, 0.12)"
                />
                <polyline
                  fill="none"
                  stroke={SPEEDUP_COLOR}
                  strokeWidth="3"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={polylinePoints}
                />
              </>
            )}

            {points.map((point) => (
              <g
                key={point.events}
                className="pd-point-group"
                onMouseEnter={() => setHovered(point)}
                onMouseLeave={() => setHovered(null)}
              >
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={hovered?.events === point.events ? 8 : 6}
                  fill="#ffffff"
                  stroke={SPEEDUP_COLOR}
                  strokeWidth="3"
                />
                <text
                  x={point.x}
                  y={Math.max(12, point.y - 12)}
                  textAnchor="middle"
                  className="pd-point-label"
                >
                  {formatNumber(point.speedup, 1)}x
                </text>
                <text
                  x={point.x}
                  y={plotH + 22}
                  textAnchor="middle"
                  className="pd-axis-label"
                >
                  {point.label}
                </text>
              </g>
            ))}
          </g>
        </svg>

        {hovered && (
          <div className="pd-tooltip">
            <strong>{formatNumber(hovered.events)} events</strong>
            <div>
              Speedup: <b>{formatNumber(hovered.speedup, 2)}x</b>
            </div>
            <div>
              Time saved: <b>{formatNumber(hovered.percent, 2)}%</b>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const normalized = (status || "UNKNOWN").toUpperCase();
  let tone = "neutral";
  if (normalized === "VERIFIED" || normalized === "OK") tone = "success";
  else if (normalized === "MISMATCH" || normalized === "ERROR") tone = "danger";
  else if (normalized === "PARTIAL" || normalized === "INCOMPLETE" || normalized === "EMPTY") {
    tone = "warning";
  }
  return <span className={`pd-badge pd-badge-${tone}`}>{normalized}</span>;
}

function PerformanceDashboard() {
  const [summary, setSummary] = useState(null);
  const [rawRows, setRawRows] = useState([]);
  const [selectedEvents, setSelectedEvents] = useState(100000);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [detailStatus, setDetailStatus] = useState("idle"); // idle | loading | ready | missing | error
  const [detailError, setDetailError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [runtimeMetric, setRuntimeMetric] = useState("latency"); // latency | total
  const [showRawTable, setShowRawTable] = useState(false);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [summaryData, rawData] = await Promise.all([
        api.getBenchmarks(),
        api.getRawBenchmarks(),
      ]);
      setSummary(summaryData);
      setRawRows(Array.isArray(rawData) ? rawData : []);
    } catch (err) {
      setError(
        err?.message ||
          "Could not connect to the MatchBook backend API at http://localhost:8080."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchInitial() {
      try {
        const [summaryData, rawData] = await Promise.all([
          api.getBenchmarks(),
          api.getRawBenchmarks(),
        ]);
        if (!cancelled) {
          setSummary(summaryData);
          setRawRows(Array.isArray(rawData) ? rawData : []);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err?.message ||
              "Could not connect to the MatchBook backend API at http://localhost:8080."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  // Exercise GET /api/benchmarks/{events} whenever the user switches the size selector
  useEffect(() => {
    if (!summary) return;
    let cancelled = false;

    async function fetchDetail() {
      setDetailStatus("loading");
      setDetailError("");
      try {
        const result = await api.getBenchmarkByEvents(selectedEvents);
        if (!cancelled) {
          setSelectedDetail(result);
          setDetailStatus("ready");
        }
      } catch (err) {
        if (cancelled) return;
        if (err?.status === 404) {
          setSelectedDetail(null);
          setDetailStatus("missing");
        } else {
          setSelectedDetail(null);
          setDetailStatus("error");
          setDetailError(err?.message || "Failed to load details for selected size.");
        }
      }
    }

    fetchDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedEvents, summary]);

  const comparisonsByEvents = useMemo(() => {
    const map = new Map();
    if (summary?.comparisons) {
      summary.comparisons.forEach((c) => map.set(c.events, c));
    }
    return map;
  }, [summary]);

  const measuredComparisons = useMemo(() => {
    if (!summary?.comparisons) return [];
    return summary.comparisons.filter((c) => c.complete && c.naive && c.optimized);
  }, [summary]);

  const throughputChartData = useMemo(
    () =>
      measuredComparisons.map((c) => ({
        label: INPUT_SIZES.find((s) => s.events === c.events)?.label || formatCompact(c.events),
        sublabel: `${formatNumber(c.activeScale)} active`,
        naive: c.naive.throughputEventsPerSec,
        optimized: c.optimized.throughputEventsPerSec,
      })),
    [measuredComparisons]
  );

  const latencyChartData = useMemo(
    () =>
      measuredComparisons.map((c) => ({
        label: INPUT_SIZES.find((s) => s.events === c.events)?.label || formatCompact(c.events),
        sublabel: `${formatNumber(c.activeScale)} active`,
        naive: runtimeMetric === "latency" ? c.naive.avgLatencyNs : c.naive.avgTotalMs,
        optimized:
          runtimeMetric === "latency" ? c.optimized.avgLatencyNs : c.optimized.avgTotalMs,
      })),
    [measuredComparisons, runtimeMetric]
  );

  const memoryChartData = useMemo(
    () =>
      measuredComparisons.map((c) => ({
        label: INPUT_SIZES.find((s) => s.events === c.events)?.label || formatCompact(c.events),
        sublabel: `${formatNumber(c.activeScale)} active`,
        naive: c.naive.peakMemoryMb,
        optimized: c.optimized.peakMemoryMb,
      })),
    [measuredComparisons]
  );

  const operationChartData = useMemo(() => {
    if (!selectedDetail?.complete || !selectedDetail.naive || !selectedDetail.optimized) {
      return [];
    }
    return [
      {
        label: "Insertion",
        sublabel: "avg ns/op",
        naive: selectedDetail.naive.avgInsertionNs,
        optimized: selectedDetail.optimized.avgInsertionNs,
      },
      {
        label: "Matching",
        sublabel: "avg ns/op",
        naive: selectedDetail.naive.avgMatchingNs,
        optimized: selectedDetail.optimized.avgMatchingNs,
      },
      {
        label: "Cancellation",
        sublabel: "avg ns/op",
        naive: selectedDetail.naive.avgCancellationNs,
        optimized: selectedDetail.optimized.avgCancellationNs,
      },
    ];
  }, [selectedDetail]);

  const selectedLabel =
    INPUT_SIZES.find((s) => s.events === selectedEvents)?.label || formatNumber(selectedEvents);

  if (loading) {
    return (
      <section className="perf-dashboard" aria-busy="true">
        <div className="pd-state-card">
          <div className="pd-spinner" aria-hidden="true" />
          <h3>Loading Benchmark Results...</h3>
          <p>Fetching live measurements from <code>/api/benchmarks</code>.</p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="perf-dashboard">
        <div className="pd-state-card pd-state-error">
          <h3>Unable to Load Benchmark Data</h3>
          <p>{error}</p>
          <p className="pd-hint">
            Make sure the Spring Boot backend is running on <code>http://localhost:8080</code>{" "}
            and serving <code>benchmark-results/benchmark.csv</code>.
          </p>
          <button type="button" className="pd-btn-primary" onClick={loadDashboardData}>
            Retry Connection
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="perf-dashboard">
      {/* Header */}
      <header className="pd-header">
        <div>
          <h2>Performance Comparison Dashboard</h2>
          <p className="pd-subtitle">
            Live comparison of <strong>Naive</strong> vs <strong>Optimized</strong> matching
            engines backed directly by <code>benchmark.csv</code>.
          </p>
        </div>
        <div className="pd-header-actions">
          <StatusBadge status={summary?.status} />
          <StatusBadge status={summary?.allVerified ? "VERIFIED" : "INCOMPLETE"} />
          <button type="button" className="pd-btn-primary" onClick={loadDashboardData}>
            Refresh Data
          </button>
        </div>
      </header>

      {/* API metadata strip */}
      <div className="pd-meta-strip">
        <span>
          <strong>Source:</strong> <code>{summary?.sourceFile || "benchmark-results/benchmark.csv"}</code>
        </span>
        <span>
          <strong>Last updated:</strong> {formatTimestamp(summary?.lastUpdated)}
        </span>
        <span>
          <strong>Completed sizes:</strong> {summary?.completedSizes?.length || 0} /{" "}
          {summary?.configuredSizes?.length || INPUT_SIZES.length}
        </span>
      </div>

      {/* Warnings / non-OK API notice */}
      {summary && !summary.available && (
        <div className="pd-alert pd-alert-warning" role="status">
          <strong>{summary.status}:</strong> {summary.message}
        </div>
      )}
      {summary?.warnings?.length > 0 && (
        <div className="pd-alert pd-alert-warning" role="status">
          <strong>Data warnings:</strong>
          <ul>
            {summary.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Input Size Selector */}
      <div className="pd-selector-bar">
        <span className="pd-selector-label">Select Input Size:</span>
        <div className="pd-size-pills" role="tablist" aria-label="Benchmark input sizes">
          {INPUT_SIZES.map((item) => {
            const comp = comparisonsByEvents.get(item.events);
            const isMeasured = Boolean(comp?.complete);
            const isSelected = selectedEvents === item.events;
            return (
              <button
                key={item.events}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`pd-size-pill ${isSelected ? "selected" : ""} ${
                  isMeasured ? "measured" : "unmeasured"
                }`}
                onClick={() => setSelectedEvents(item.events)}
              >
                <span className="pd-pill-label">{item.label}</span>
                <span className="pd-pill-status">
                  {isMeasured ? "Measured" : "Not measured"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Size Detail KPIs */}
      <div className="pd-detail-section">
        <div className="pd-section-title">
          <h3>
            {selectedLabel} Events ({formatNumber(selectedEvents)} operations)
          </h3>
          {selectedDetail?.complete && (
            <StatusBadge status={selectedDetail.correctnessStatus} />
          )}
        </div>

        {detailStatus === "loading" && (
          <div className="pd-inline-state">
            <div className="pd-spinner pd-spinner-sm" aria-hidden="true" />
            <span>Loading {selectedLabel} details from <code>/api/benchmarks/{selectedEvents}</code>...</span>
          </div>
        )}

        {detailStatus === "error" && (
          <div className="pd-alert pd-alert-danger">{detailError}</div>
        )}

        {detailStatus === "missing" && (
          <div className="pd-state-card pd-not-measured">
            <h4>Not measured yet</h4>
            <p>
              No benchmark results exist for <strong>{formatNumber(selectedEvents)} events</strong>{" "}
              in <code>benchmark.csv</code>. No estimated or hardcoded values are shown.
            </p>
            <p className="pd-hint">
              Run <code>BenchmarkMain --events={selectedEvents} --runs=5</code> to measure this size.
            </p>
          </div>
        )}

        {detailStatus === "ready" && selectedDetail && (
          <>
            {!selectedDetail.complete ? (
              <div className="pd-alert pd-alert-warning">
                <strong>Incomplete benchmark pair:</strong> Missing engine(s):{" "}
                {selectedDetail.missingEngines?.join(", ") || "unknown"}.
              </div>
            ) : (
              <>
                <div className="pd-kpi-grid">
                  <div className="pd-kpi-card pd-kpi-highlight">
                    <span className="pd-kpi-label">Speedup Multiplier</span>
                    <span className="pd-kpi-value">
                      {selectedDetail.speedupMultiplier !== null
                        ? `${formatNumber(selectedDetail.speedupMultiplier, 2)}x`
                        : "—"}
                    </span>
                    <span className="pd-kpi-sub">
                      {selectedDetail.speedupPercent !== null
                        ? `${formatNumber(selectedDetail.speedupPercent, 2)}% faster total time`
                        : "Not available"}
                    </span>
                  </div>

                  <div className="pd-kpi-card">
                    <span className="pd-kpi-label">Throughput (events/sec)</span>
                    <span className="pd-kpi-value pd-text-opt">
                      {formatNumber(selectedDetail.optimized.throughputEventsPerSec)}
                    </span>
                    <span className="pd-kpi-sub">
                      Naive: {formatNumber(selectedDetail.naive.throughputEventsPerSec)} (
                      {selectedDetail.throughputRatio !== null
                        ? `${formatNumber(selectedDetail.throughputRatio, 2)}x`
                        : "—"}
                      )
                    </span>
                  </div>

                  <div className="pd-kpi-card">
                    <span className="pd-kpi-label">Avg Latency (ns/event)</span>
                    <span className="pd-kpi-value pd-text-opt">
                      {formatNumber(selectedDetail.optimized.avgLatencyNs, 1)}
                    </span>
                    <span className="pd-kpi-sub">
                      Naive: {formatNumber(selectedDetail.naive.avgLatencyNs, 1)} ns (
                      {selectedDetail.latencyReductionPercent !== null
                        ? `-${formatNumber(selectedDetail.latencyReductionPercent, 2)}%`
                        : "—"}
                      )
                    </span>
                  </div>

                  <div className="pd-kpi-card">
                    <span className="pd-kpi-label">Retained Heap (MB)</span>
                    <span className="pd-kpi-value">
                      {formatNumber(selectedDetail.optimized.peakMemoryMb, 2)} MB
                    </span>
                    <span className="pd-kpi-sub">
                      Naive: {formatNumber(selectedDetail.naive.peakMemoryMb, 2)} MB (
                      {selectedDetail.memoryOverheadMb >= 0 ? "+" : ""}
                      {formatNumber(selectedDetail.memoryOverheadMb, 2)} MB)
                    </span>
                  </div>

                  <div className="pd-kpi-card">
                    <span className="pd-kpi-label">Total Time (avg)</span>
                    <span className="pd-kpi-value pd-text-opt">
                      {formatDurationMs(selectedDetail.optimized.avgTotalMs)}
                    </span>
                    <span className="pd-kpi-sub">
                      Naive: {formatDurationMs(selectedDetail.naive.avgTotalMs)}
                    </span>
                  </div>

                  <div className="pd-kpi-card">
                    <span className="pd-kpi-label">Correctness & Stream</span>
                    <span className="pd-kpi-value">
                      <StatusBadge status={selectedDetail.correctnessStatus} />
                    </span>
                    <span className="pd-kpi-sub">
                      {formatNumber(selectedDetail.optimized.trades)} trades ·{" "}
                      {formatNumber(selectedDetail.optimized.partialFills)} partial fills ·{" "}
                      {selectedDetail.optimized.runs} runs each
                    </span>
                  </div>
                </div>

                {/* Variance honesty note if Naive min/max differ significantly */}
                {selectedDetail.naive.minTotalMs > 0 &&
                  selectedDetail.naive.maxTotalMs / selectedDetail.naive.minTotalMs >= 1.8 && (
                    <div className="pd-alert pd-alert-info">
                      <strong>Timing variance notice:</strong> For {selectedLabel} events, Naive
                      runs ranged from{" "}
                      <b>{formatDurationMs(selectedDetail.naive.minTotalMs)}</b> to{" "}
                      <b>{formatDurationMs(selectedDetail.naive.maxTotalMs)}</b> (likely due to
                      laptop power/thermal throttling). Optimized ranged from{" "}
                      <b>{formatDurationMs(selectedDetail.optimized.minTotalMs)}</b> to{" "}
                      <b>{formatDurationMs(selectedDetail.optimized.maxTotalMs)}</b>.
                    </div>
                  )}

                {/* Operation counts bar */}
                <div className="pd-op-metrics-row">
                  <div className="pd-mini-stat">
                    <span>Active Scale</span>
                    <strong>{formatNumber(selectedDetail.activeScale)}</strong>
                  </div>
                  <div className="pd-mini-stat">
                    <span>Max Active Orders</span>
                    <strong>{formatNumber(selectedDetail.optimized.maxActiveOrders)}</strong>
                  </div>
                  <div className="pd-mini-stat">
                    <span>Executed Trades</span>
                    <strong>{formatNumber(selectedDetail.optimized.trades)}</strong>
                  </div>
                  <div className="pd-mini-stat">
                    <span>Partial Fills</span>
                    <strong>{formatNumber(selectedDetail.optimized.partialFills)}</strong>
                  </div>
                  <div className="pd-mini-stat">
                    <span>Cancellations</span>
                    <strong>{formatNumber(selectedDetail.optimized.cancellations)}</strong>
                  </div>
                  <div className="pd-mini-stat">
                    <span>Measured Runs</span>
                    <strong>
                      Naive {selectedDetail.naive.runs} / Opt {selectedDetail.optimized.runs}
                    </strong>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Interactive Charts Grid */}
      <div className="pd-charts-grid">
        <GroupedBarChart
          title="Throughput Comparison"
          subtitle="Higher is better (events processed per second)"
          data={throughputChartData}
          unit="events/s"
          defaultLogScale={true}
          formatValue={(v) => `${formatNumber(v)} events/s`}
        />

        <div className="pd-chart-with-tab">
          <div className="pd-inline-metric-tabs" role="group" aria-label="Runtime metric">
            <button
              type="button"
              className={runtimeMetric === "latency" ? "active" : ""}
              onClick={() => setRuntimeMetric("latency")}
            >
              Avg Latency (ns)
            </button>
            <button
              type="button"
              className={runtimeMetric === "total" ? "active" : ""}
              onClick={() => setRuntimeMetric("total")}
            >
              Avg Total Time (ms)
            </button>
          </div>
          <GroupedBarChart
            title={
              runtimeMetric === "latency"
                ? "Average Latency Comparison"
                : "Total Runtime Comparison"
            }
            subtitle="Lower is better — toggle Linear/Log to inspect huge differences"
            data={latencyChartData}
            unit={runtimeMetric === "latency" ? "ns" : "ms"}
            defaultLogScale={true}
            formatValue={(v) =>
              runtimeMetric === "latency" ? `${formatNumber(v, 1)} ns/event` : formatDurationMs(v)
            }
          />
        </div>

        <GroupedBarChart
          title={`Operation Breakdown (${selectedLabel} events)`}
          subtitle="Insertion, Matching, and Cancellation time (lower is better)"
          data={operationChartData}
          unit="ns"
          defaultLogScale={true}
          formatValue={(v) => `${formatNumber(v, 1)} ns/op`}
        />

        <GroupedBarChart
          title="Memory Usage (Retained Heap)"
          subtitle="TreeMap + HashMap + LinkedHashMap uses more memory for O(log P) speed"
          data={memoryChartData}
          unit="MB"
          defaultLogScale={false}
          formatValue={(v) => `${formatNumber(v, 2)} MB`}
        />
      </div>

      {/* Speedup Scaling Chart */}
      <div className="pd-full-chart-row">
        <SpeedupTrendChart comparisons={summary?.comparisons || []} />
      </div>

      {/* Summary Comparison Table */}
      <div className="pd-table-card">
        <div className="pd-table-header">
          <h3>Comparison Table (All 5 Configured Input Sizes)</h3>
          <p className="pd-chart-subtitle">
            Real CSV measurements only — unmeasured configurations clearly marked.
          </p>
        </div>
        <div className="pd-table-scroll">
          <table className="pd-table">
            <thead>
              <tr>
                <th>Size</th>
                <th>Active Scale</th>
                <th>Runs</th>
                <th>Naive Avg (ms)</th>
                <th>Opt Avg (ms)</th>
                <th>Speedup</th>
                <th>Naive TPS</th>
                <th>Opt TPS</th>
                <th>Naive Lat (ns)</th>
                <th>Opt Lat (ns)</th>
                <th>Insert (N / O ns)</th>
                <th>Match (N / O ns)</th>
                <th>Cancel (N / O ns)</th>
                <th>Memory (N / O MB)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {INPUT_SIZES.map((item) => {
                const comp = comparisonsByEvents.get(item.events);
                const isSelected = selectedEvents === item.events;
                if (!comp) {
                  return (
                    <tr
                      key={item.events}
                      className={`pd-row-missing ${isSelected ? "pd-row-selected" : ""}`}
                      onClick={() => setSelectedEvents(item.events)}
                    >
                      <td>
                        <strong>{item.label}</strong>
                      </td>
                      <td colSpan={13} className="pd-missing-cell">
                        Not measured yet
                      </td>
                      <td>
                        <span className="pd-badge pd-badge-neutral">PENDING</span>
                      </td>
                    </tr>
                  );
                }

                const n = comp.naive;
                const o = comp.optimized;
                return (
                  <tr
                    key={item.events}
                    className={isSelected ? "pd-row-selected" : ""}
                    onClick={() => setSelectedEvents(item.events)}
                  >
                    <td>
                      <strong>{item.label}</strong>
                    </td>
                    <td>{formatNumber(comp.activeScale)}</td>
                    <td>{comp.complete ? `${n.runs} / ${o.runs}` : n?.runs ?? o?.runs ?? "—"}</td>
                    <td>{n ? formatNumber(n.avgTotalMs, 2) : "—"}</td>
                    <td>{o ? formatNumber(o.avgTotalMs, 2) : "—"}</td>
                    <td className="pd-speedup-cell">
                      {comp.speedupMultiplier !== null
                        ? `${formatNumber(comp.speedupMultiplier, 2)}x`
                        : "—"}
                    </td>
                    <td>{n ? formatNumber(n.throughputEventsPerSec) : "—"}</td>
                    <td>{o ? formatNumber(o.throughputEventsPerSec) : "—"}</td>
                    <td>{n ? formatNumber(n.avgLatencyNs, 1) : "—"}</td>
                    <td>{o ? formatNumber(o.avgLatencyNs, 1) : "—"}</td>
                    <td>
                      {n ? formatNumber(n.avgInsertionNs, 1) : "—"} /{" "}
                      {o ? formatNumber(o.avgInsertionNs, 1) : "—"}
                    </td>
                    <td>
                      {n ? formatNumber(n.avgMatchingNs, 1) : "—"} /{" "}
                      {o ? formatNumber(o.avgMatchingNs, 1) : "—"}
                    </td>
                    <td>
                      {n ? formatNumber(n.avgCancellationNs, 1) : "—"} /{" "}
                      {o ? formatNumber(o.avgCancellationNs, 1) : "—"}
                    </td>
                    <td>
                      {n ? formatNumber(n.peakMemoryMb, 2) : "—"} /{" "}
                      {o ? formatNumber(o.peakMemoryMb, 2) : "—"}
                    </td>
                    <td>
                      <StatusBadge status={comp.correctnessStatus} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Historical Snapshot Comparison (baseline vs current CSV) */}
      <HistoricalBenchmarkComparison />

      {/* Expandable Raw CSV Data Table (from GET /api/benchmarks/raw) */}
      <div className="pd-table-card">
        <div className="pd-table-header pd-table-header-row">
          <div>
            <h3>Raw CSV Rows (<code>/api/benchmarks/raw</code>)</h3>
            <p className="pd-chart-subtitle">
              {rawRows.length} row(s) loaded directly from the backend CSV file.
            </p>
          </div>
          <button
            type="button"
            className="pd-btn-secondary"
            onClick={() => setShowRawTable((prev) => !prev)}
          >
            {showRawTable ? "Hide Raw Rows" : "Show Raw Rows"}
          </button>
        </div>

        {showRawTable && (
          <div className="pd-table-scroll">
            {rawRows.length === 0 ? (
              <p className="pd-chart-empty">No raw CSV rows available.</p>
            ) : (
              <table className="pd-table pd-table-compact">
                <thead>
                  <tr>
                    <th>Events</th>
                    <th>Active</th>
                    <th>Engine</th>
                    <th>Runs</th>
                    <th>Avg (ms)</th>
                    <th>Min (ms)</th>
                    <th>Max (ms)</th>
                    <th>Latency (ns)</th>
                    <th>TPS</th>
                    <th>Insert (ns)</th>
                    <th>Match (ns)</th>
                    <th>Cancel (ns)</th>
                    <th>Mem (MB)</th>
                    <th>Trades</th>
                    <th>Partial</th>
                    <th>Cancels</th>
                    <th>Max Active</th>
                  </tr>
                </thead>
                <tbody>
                  {rawRows.map((row, idx) => (
                    <tr key={`${row.events}-${row.engine}-${idx}`}>
                      <td>{formatNumber(row.events)}</td>
                      <td>{formatNumber(row.activeScale)}</td>
                      <td>
                        <span
                          className={`pd-engine-tag ${
                            row.engine === "optimized" ? "opt" : "naive"
                          }`}
                        >
                          {row.engine}
                        </span>
                      </td>
                      <td>{row.runs}</td>
                      <td>{formatNumber(row.avgTotalMs, 3)}</td>
                      <td>{formatNumber(row.minTotalMs, 3)}</td>
                      <td>{formatNumber(row.maxTotalMs, 3)}</td>
                      <td>{formatNumber(row.avgLatencyNs, 1)}</td>
                      <td>{formatNumber(row.throughputEventsPerSec)}</td>
                      <td>{formatNumber(row.avgInsertionNs, 1)}</td>
                      <td>{formatNumber(row.avgMatchingNs, 1)}</td>
                      <td>{formatNumber(row.avgCancellationNs, 1)}</td>
                      <td>{formatNumber(row.peakMemoryMb, 2)}</td>
                      <td>{formatNumber(row.trades)}</td>
                      <td>{formatNumber(row.partialFills)}</td>
                      <td>{formatNumber(row.cancellations)}</td>
                      <td>{formatNumber(row.maxActiveOrders)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Methodology & Honesty Notes */}
      <footer className="pd-notes">
        <p>
          <strong>Memory metric note:</strong> {summary?.memoryMetricNote}
        </p>
        <p>
          <strong>Correctness note:</strong> {summary?.correctnessNote}
        </p>
      </footer>
    </section>
  );
}

export default PerformanceDashboard;
