import { useMemo, useState } from "react";
import "./HistoricalAnalytics.css";

const STATUS_OPTIONS = ["ALL", "ACTIVE", "PARTIALLY_FILLED", "FILLED", "CANCELLED"];
const SIDE_OPTIONS = ["ALL", "BUY", "SELL"];

const STATUS_COLORS = {
  ACTIVE: "#2563eb",
  PARTIALLY_FILLED: "#d97706",
  FILLED: "#16a34a",
  CANCELLED: "#dc2626",
};

function formatNum(value, decimals = 0) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

function HorizontalBarChart({ title, items }) {
  const maxVal = Math.max(...items.map((item) => item.value), 1);

  return (
    <div className="ha-chart-card">
      <h4>{title}</h4>
      <div className="ha-hbar-list">
        {items.map((item) => {
          const pct = (item.value / maxVal) * 100;
          return (
            <div className="ha-hbar-row" key={item.label}>
              <div className="ha-hbar-meta">
                <span>{item.label}</span>
                <strong>{formatNum(item.value)}</strong>
              </div>
              <div className="ha-hbar-track">
                <div
                  className="ha-hbar-fill"
                  style={{
                    width: `${item.value > 0 ? Math.max(4, pct) : 0}%`,
                    background: item.color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function HistoricalAnalytics({ orders = [], stats = null, loading = false }) {
  const [sideFilter, setSideFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchId, setSearchId] = useState("");

  const filteredOrders = useMemo(() => {
    const query = searchId.trim();
    return orders.filter((order) => {
      if (sideFilter !== "ALL" && order.side !== sideFilter) return false;
      if (statusFilter !== "ALL" && order.status !== statusFilter) return false;
      if (query && !String(order.orderId).includes(query)) return false;
      return true;
    });
  }, [orders, sideFilter, statusFilter, searchId]);

  const sideBars = [
    { label: "BUY Orders", value: stats?.totalBuyOrders ?? 0, color: "#16a34a" },
    { label: "SELL Orders", value: stats?.totalSellOrders ?? 0, color: "#dc2626" },
  ];

  const statusBars = [
    { label: "ACTIVE", value: stats?.activeOrders ?? 0, color: STATUS_COLORS.ACTIVE },
    {
      label: "PARTIALLY_FILLED",
      value: stats?.partiallyFilledOrders ?? 0,
      color: STATUS_COLORS.PARTIALLY_FILLED,
    },
    { label: "FILLED", value: stats?.filledOrders ?? 0, color: STATUS_COLORS.FILLED },
    { label: "CANCELLED", value: stats?.cancelledOrders ?? 0, color: STATUS_COLORS.CANCELLED },
  ];

  return (
    <section className="historical-analytics">
      <div className="ha-header">
        <div>
          <h2>Historical Trading Analytics & Order Tracking</h2>
          <p className="ha-subtitle">
            Persisted in H2 database — preserves filled, partially filled, active, and cancelled
            orders across restarts.
          </p>
        </div>
        {loading && <span className="ha-loading-pill">Syncing...</span>}
      </div>

      {/* KPI Cards */}
      <div className="ha-kpi-grid">
        <div className="ha-kpi-card">
          <span>Total Orders</span>
          <strong>{formatNum(stats?.totalOrders ?? 0)}</strong>
          <small>
            BUY: {formatNum(stats?.totalBuyOrders ?? 0)} · SELL:{" "}
            {formatNum(stats?.totalSellOrders ?? 0)}
          </small>
        </div>
        <div className="ha-kpi-card">
          <span>Completed Trades</span>
          <strong>{formatNum(stats?.completedTrades ?? 0)}</strong>
          <small>Partial fill events: {formatNum(stats?.partialFillEvents ?? 0)}</small>
        </div>
        <div className="ha-kpi-card">
          <span>Cancellations</span>
          <strong className="ha-text-danger">{formatNum(stats?.cancelledOrders ?? 0)}</strong>
          <small>Filled orders: {formatNum(stats?.filledOrders ?? 0)}</small>
        </div>
        <div className="ha-kpi-card">
          <span>Trading Volume</span>
          <strong className="ha-text-primary">{formatNum(stats?.totalVolume ?? 0)}</strong>
          <small>Notional: {formatNum(stats?.totalNotionalValue ?? 0)}</small>
        </div>
        <div className="ha-kpi-card">
          <span>Avg Trade Price</span>
          <strong>
            {stats?.averageTradePrice !== null && stats?.averageTradePrice !== undefined
              ? formatNum(stats.averageTradePrice, 2)
              : "—"}
          </strong>
          <small>
            Avg qty:{" "}
            {stats?.averageTradeQuantity !== null && stats?.averageTradeQuantity !== undefined
              ? formatNum(stats.averageTradeQuantity, 2)
              : "—"}
          </small>
        </div>
        <div className="ha-kpi-card">
          <span>Quantity Fill Rate</span>
          <strong>
            {stats?.fillRatePercent !== null && stats?.fillRatePercent !== undefined
              ? `${formatNum(stats.fillRatePercent, 2)}%`
              : "—"}
          </strong>
          <small>
            {formatNum(stats?.totalFilledQuantity ?? 0)} /{" "}
            {formatNum(stats?.totalSubmittedQuantity ?? 0)} units
          </small>
        </div>
      </div>

      {/* Charts */}
      <div className="ha-charts-grid">
        <HorizontalBarChart title="BUY vs SELL Orders" items={sideBars} />
        <HorizontalBarChart title="Orders by Execution Status" items={statusBars} />
      </div>

      {/* Filter Bar */}
      <div className="ha-filter-bar">
        <div className="ha-filter-group">
          <label htmlFor="ha-search-id">Find Order ID</label>
          <input
            id="ha-search-id"
            type="text"
            value={searchId}
            onChange={(e) => setSearchId(e.target.value)}
            placeholder="e.g. 101"
          />
        </div>
        <div className="ha-filter-group">
          <label htmlFor="ha-side-filter">Side</label>
          <select
            id="ha-side-filter"
            value={sideFilter}
            onChange={(e) => setSideFilter(e.target.value)}
          >
            {SIDE_OPTIONS.map((side) => (
              <option key={side} value={side}>
                {side}
              </option>
            ))}
          </select>
        </div>
        <div className="ha-filter-group">
          <label htmlFor="ha-status-filter">Status</label>
          <select
            id="ha-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
        <div className="ha-filter-summary">
          Showing <strong>{filteredOrders.length}</strong> of <strong>{orders.length}</strong>{" "}
          order(s)
        </div>
      </div>

      {/* Historical Orders Table */}
      <div className="ha-table-scroll">
        <table className="ha-table">
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Side</th>
              <th>Price</th>
              <th>Original Qty</th>
              <th>Filled Qty</th>
              <th>Remaining Qty</th>
              <th>Status</th>
              <th>Created At</th>
              <th>Updated At</th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={9} className="ha-empty-cell">
                  {orders.length === 0
                    ? "No historical orders recorded yet. Submit a BUY or SELL order above to start tracking."
                    : "No orders match the current filters."}
                </td>
              </tr>
            ) : (
              filteredOrders.map((order) => (
                <tr key={order.orderId}>
                  <td>
                    <strong>{order.orderId}</strong>
                  </td>
                  <td>
                    <span className={`ha-side-badge ha-side-${order.side?.toLowerCase()}`}>
                      {order.side}
                    </span>
                  </td>
                  <td>{formatNum(order.price)}</td>
                  <td>{formatNum(order.originalQuantity)}</td>
                  <td>{formatNum(order.filledQuantity)}</td>
                  <td>{formatNum(order.remainingQuantity)}</td>
                  <td>
                    <span className={`ha-status-badge ha-status-${order.status?.toLowerCase()}`}>
                      {order.status}
                    </span>
                  </td>
                  <td>{formatTime(order.createdAt)}</td>
                  <td>{formatTime(order.updatedAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default HistoricalAnalytics;
