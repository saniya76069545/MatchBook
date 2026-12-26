const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";

async function request(endpoint, options = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const responseText = await response.text();

  let data = null;
  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      data = responseText;
    }
  }

  if (!response.ok) {
    const message =
      typeof data === "object" && data?.message
        ? data.message
        : typeof data === "string"
          ? data
          : `Request failed (${response.status})`;

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}

const api = {
  // Check whether the backend is running
  checkHealth() {
    return request("/api/health");
  },

  // Submit a new BUY or SELL order
  submitOrder(order) {
    return request("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        id: Number(order.id),
        side: order.side,
        price: Number(order.price),
        quantity: Number(order.quantity),
      }),
    });
  },

  // Cancel an active order
  cancelOrder(id) {
    return request(`/api/orders/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  // Fetch the current order book
  getOrderBook() {
    return request("/api/orderbook");
  },

  // Fetch executed trades
  getTrades() {
    return request("/api/trades");
  },

  // Fetch best bid and ask
  getBestPrices() {
    return request("/api/market/best-prices");
  },

  // Fetch paired benchmark summary and comparison metrics
  getBenchmarks() {
    return request("/api/benchmarks");
  },

  // Fetch benchmark comparison for a single event count (e.g. 10000, 500000)
  getBenchmarkByEvents(events) {
    return request(`/api/benchmarks/${encodeURIComponent(events)}`);
  },

  // Fetch flat raw CSV rows parsed by the backend
  getRawBenchmarks() {
    return request("/api/benchmarks/raw");
  },

  // Compare two saved benchmark CSV snapshots (baseline vs current)
  getBenchmarkHistory(baseline, current) {
    const params = new URLSearchParams();
    if (baseline) params.set("baseline", baseline);
    if (current) params.set("current", current);
    const query = params.toString();
    return request(`/api/benchmarks/history${query ? `?${query}` : ""}`);
  },

  // Fetch persisted historical BUY/SELL orders with optional filters
  getOrderHistory({ side, status, orderId } = {}) {
    const params = new URLSearchParams();
    if (side) params.set("side", side);
    if (status) params.set("status", status);
    if (orderId !== undefined && orderId !== null && String(orderId).trim() !== "") {
      params.set("orderId", String(orderId).trim());
    }
    const query = params.toString();
    return request(`/api/orders/history${query ? `?${query}` : ""}`);
  },

  // Fetch one historical order by its Order ID
  getOrderById(id) {
    return request(`/api/orders/history/${encodeURIComponent(id)}`);
  },

  // Fetch aggregated historical trading & execution statistics
  getHistoricalStats() {
    return request("/api/orders/history/stats");
  },

  // Fetch persisted executed trades with timestamps and notional values
  getTradeHistory() {
    return request("/api/trades/history");
  },
};

export default api;