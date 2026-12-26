import { useEffect, useState } from "react";
import api from "../services/api";
import "./HistoricalBenchmarkComparison.css";

function formatNumber(val, decimals = 2) {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return val.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatSignedPercent(val) {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  const sign = val > 0 ? "+" : "";
  return `${sign}${val.toFixed(2)}%`;
}

function HistoricalBenchmarkComparison() {
  const [history, setHistory] = useState(null);
  const [baseline, setBaseline] = useState("");
  const [current, setCurrent] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const data = await api.getBenchmarkHistory(baseline || undefined, current || undefined);
        if (!cancelled) {
          setHistory(data);
          if (!baseline && data?.baselineFile) setBaseline(data.baselineFile);
          if (!current && data?.currentFile) setCurrent(data.currentFile);
        }
      } catch (err) {
        if (!cancelled) setError(err?.message || "Could not load benchmark history.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [baseline, current]);

  const entries = history?.comparisons || [];
  const maxMs = Math.max(
    ...entries.flatMap((e) => [e.baselineAvgTotalMs, e.currentAvgTotalMs]),
    1
  );

  return (
    <div className="pd-table-card hbc-card">
      <div className="hbc-header">
        <div>
          <h3>Historical Benchmark Comparison (Snapshot vs. Current)</h3>
          <p className="pd-chart-subtitle">
            Compare any two saved CSV files inside <code>benchmark-results/</code> — zero hardcoded
            numbers.
          </p>
        </div>

        {history?.availableSnapshots?.length > 0 && (
          <div className="hbc-selectors">
            <label>
              <span>Baseline</span>
              <select value={baseline} onChange={(e) => setBaseline(e.target.value)}>
                {history.availableSnapshots.map((file) => (
                  <option key={file} value={file}>
                    {file}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Current</span>
              <select value={current} onChange={(e) => setCurrent(e.target.value)}>
                {history.availableSnapshots.map((file) => (
                  <option key={file} value={file}>
                    {file}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>

      {loading && <p className="hbc-status">Loading snapshot comparison...</p>}
      {error && <div className="pd-alert pd-alert-danger">{error}</div>}

      {!loading && !error && history && entries.length === 0 && (
        <p className="hbc-status">{history.message}</p>
      )}

      {!loading && !error && entries.length > 0 && (
        <>
          <div className="hbc-bars">
            {entries.map((entry) => {
              const basePct = (entry.baselineAvgTotalMs / maxMs) * 100;
              const currPct = (entry.currentAvgTotalMs / maxMs) * 100;
              return (
                <div className="hbc-bar-item" key={`${entry.events}-${entry.engine}`}>
                  <div className="hbc-bar-title">
                    <span>
                      <strong>{entry.events.toLocaleString()}</strong> events ·{" "}
                      <span className={`pd-engine-tag ${entry.engine === "optimized" ? "opt" : "naive"}`}>
                        {entry.engine}
                      </span>
                    </span>
                    <span className={`hbc-trend hbc-trend-${entry.trend.toLowerCase()}`}>
                      {entry.trend}
                    </span>
                  </div>
                  <div className="hbc-bar-track-row">
                    <span className="hbc-bar-tag">Baseline ({entry.baselineRuns}r)</span>
                    <div className="hbc-track">
                      <div className="hbc-fill hbc-fill-base" style={{ width: `${Math.max(3, basePct)}%` }} />
                    </div>
                    <span className="hbc-val">{formatNumber(entry.baselineAvgTotalMs, 2)} ms</span>
                  </div>
                  <div className="hbc-bar-track-row">
                    <span className="hbc-bar-tag">Current ({entry.currentRuns}r)</span>
                    <div className="hbc-track">
                      <div className="hbc-fill hbc-fill-curr" style={{ width: `${Math.max(3, currPct)}%` }} />
                    </div>
                    <span className="hbc-val">{formatNumber(entry.currentAvgTotalMs, 2)} ms</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pd-table-scroll">
            <table className="pd-table pd-table-compact">
              <thead>
                <tr>
                  <th>Events</th>
                  <th>Engine</th>
                  <th>Runs (Base / Curr)</th>
                  <th>Base ms</th>
                  <th>Curr ms</th>
                  <th>Time Δ</th>
                  <th>Base TPS</th>
                  <th>Curr TPS</th>
                  <th>TPS Δ</th>
                  <th>Mem Δ (MB)</th>
                  <th>Trend</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={`tbl-${entry.events}-${entry.engine}`}>
                    <td>{entry.events.toLocaleString()}</td>
                    <td>{entry.engine}</td>
                    <td>
                      {entry.baselineRuns} / {entry.currentRuns}
                    </td>
                    <td>{formatNumber(entry.baselineAvgTotalMs, 2)}</td>
                    <td>{formatNumber(entry.currentAvgTotalMs, 2)}</td>
                    <td>{formatSignedPercent(entry.totalTimeChangePercent)}</td>
                    <td>{formatNumber(entry.baselineThroughput, 0)}</td>
                    <td>{formatNumber(entry.currentThroughput, 0)}</td>
                    <td>{formatSignedPercent(entry.throughputChangePercent)}</td>
                    <td>
                      {entry.memoryChangeMb > 0 ? "+" : ""}
                      {formatNumber(entry.memoryChangeMb, 2)}
                    </td>
                    <td>
                      <span className={`hbc-trend hbc-trend-${entry.trend.toLowerCase()}`}>
                        {entry.trend}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default HistoricalBenchmarkComparison;
