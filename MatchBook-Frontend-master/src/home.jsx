import { useCallback, useEffect, useMemo, useState } from "react";
import "./home.css";

import api from "./services/api";
import OrderBook from "./components/orderbook";
import OrderCancellation from "./components/OrderCancellation";
import TradeHistory from "./components/TradeHistory";
import MarketInfo from "./components/MarketInfo";
import EngineSelection from "./components/EngineSelection";
import PerformanceDashboard from "./components/PerformanceDashboard";
import HistoricalAnalytics from "./components/HistoricalAnalytics";

function Home({ onLogout }) {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [orderBook, setOrderBook] = useState({ bids: [], asks: [] });
  const [orderHistory, setOrderHistory] = useState([]);
  const [trades, setTrades] = useState([]);
  const [marketSummary, setMarketSummary] = useState({ bestBid: null, bestAsk: null });
  const [stats, setStats] = useState(null);
  const [loadingMarket, setLoadingMarket] = useState(false);
  const [apiError, setApiError] = useState("");
  const [message, setMessage] = useState("");

  const fetchTradingData = useCallback(async () => {
    setLoadingMarket(true);
    setApiError("");
    try {
      const [bookData, tradesData, marketData, historyData, statsData] = await Promise.all([
        api.getOrderBook(),
        api.getTradeHistory(),
        api.getBestPrices(),
        api.getOrderHistory(),
        api.getHistoricalStats(),
      ]);
      setOrderBook({
        bids: Array.isArray(bookData?.bids) ? bookData.bids : [],
        asks: Array.isArray(bookData?.asks) ? bookData.asks : [],
      });
      setTrades(Array.isArray(tradesData) ? tradesData : []);
      setMarketSummary(marketData || { bestBid: null, bestAsk: null });
      setOrderHistory(Array.isArray(historyData) ? historyData : []);
      setStats(statsData || null);
    } catch (err) {
      setApiError(
        err?.message ||
          "Could not connect to backend API at http://localhost:8080."
      );
    } finally {
      setLoadingMarket(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== "trading") return;
    let cancelled = false;

    async function load() {
      try {
        const [bookData, tradesData, marketData, historyData, statsData] = await Promise.all([
          api.getOrderBook(),
          api.getTradeHistory(),
          api.getBestPrices(),
          api.getOrderHistory(),
          api.getHistoricalStats(),
        ]);
        if (!cancelled) {
          setOrderBook({
            bids: Array.isArray(bookData?.bids) ? bookData.bids : [],
            asks: Array.isArray(bookData?.asks) ? bookData.asks : [],
          });
          setTrades(Array.isArray(tradesData) ? tradesData : []);
          setMarketSummary(marketData || { bestBid: null, bestAsk: null });
          setOrderHistory(Array.isArray(historyData) ? historyData : []);
          setStats(statsData || null);
          setApiError("");
        }
      } catch (err) {
        if (!cancelled) {
          setApiError(
            err?.message ||
              "Could not connect to backend API at http://localhost:8080."
          );
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  // Map Order ID -> Historical status so the live Order Book shows ACTIVE vs PARTIALLY_FILLED
  const statusById = useMemo(() => {
    const map = new Map();
    orderHistory.forEach((order) => map.set(order.orderId, order.status));
    return map;
  }, [orderHistory]);

  const enrichedBids = useMemo(
    () =>
      orderBook.bids.map((b) => ({
        ...b,
        side: "BUY",
        status: statusById.get(b.orderId) || "ACTIVE",
      })),
    [orderBook.bids, statusById]
  );

  const enrichedAsks = useMemo(
    () =>
      orderBook.asks.map((a) => ({
        ...a,
        side: "SELL",
        status: statusById.get(a.orderId) || "ACTIVE",
      })),
    [orderBook.asks, statusById]
  );

  const activeOrders = useMemo(
    () => [...enrichedBids, ...enrichedAsks],
    [enrichedBids, enrichedAsks]
  );

  // Place an order against the live Spring Boot + H2 backend
  const handleOrderSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const newOrder = {
      id: Number(form.elements.id.value),
      side: form.elements.side.value,
      price: Number(form.elements.price.value),
      quantity: Number(form.elements.quantity.value),
    };

    if (
      !Number.isInteger(newOrder.id) ||
      newOrder.id <= 0 ||
      !Number.isInteger(newOrder.price) ||
      newOrder.price <= 0 ||
      !Number.isInteger(newOrder.quantity) ||
      newOrder.quantity <= 0
    ) {
      setMessage("Please enter positive whole numbers for Order ID, Price (ticks), and Quantity.");
      return;
    }

    try {
      const response = await api.submitOrder(newOrder);
      setMessage(
        `Order #${response.id} (${response.side}) submitted — status: ${response.status}, remaining: ${response.remainingQuantity}.`
      );
      form.reset();
      await fetchTradingData();
    } catch (err) {
      setMessage(err?.message || "Failed to submit order.");
    }
  };

  // Cancel an order against the live Spring Boot + H2 backend
  const handleCancelOrder = async (id) => {
    try {
      await api.cancelOrder(id);
      setMessage(`Order #${id} cancelled successfully!`);
      await fetchTradingData();
      return true;
    } catch (err) {
      setMessage(err?.message || "Order could not be cancelled.");
      return false;
    }
  };

  const bestBid = marketSummary?.bestBid ?? null;
  const bestAsk = marketSummary?.bestAsk ?? null;
  const spread = bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;

  return (
    <div className="home-container">
      <h1>MatchBook</h1>
      <p>Exchange your trades seamlessly!</p>

      <h2>Welcome to MatchBook</h2>
      <p>Start exploring and managing your trades.</p>

      <button onClick={onLogout}>Logout</button>

      {/* View Navigation */}
      <nav className="home-tabs" aria-label="MatchBook sections">
        <button
          type="button"
          className={activeTab === "dashboard" ? "home-tab active" : "home-tab"}
          onClick={() => setActiveTab("dashboard")}
        >
          Performance Dashboard
        </button>
        <button
          type="button"
          className={activeTab === "trading" ? "home-tab active" : "home-tab"}
          onClick={() => setActiveTab("trading")}
        >
          Trading Workspace
        </button>
      </nav>

      {activeTab === "dashboard" ? (
        <PerformanceDashboard />
      ) : (
        <>
          {apiError && (
            <div className="home-api-error" role="alert">
              <strong>Backend offline or unreachable:</strong> {apiError}
            </div>
          )}

          {/* Place Order */}
          <div className="order-container">
            <h2>Place Your Order</h2>

            <form onSubmit={handleOrderSubmit}>
              <label>Order ID</label>
              <input
                type="number"
                name="id"
                min="1"
                step="1"
                placeholder="Enter unique order ID"
                required
              />

              <label>Order Side</label>
              <select name="side" defaultValue="" required>
                <option value="" disabled>
                  Select BUY or SELL
                </option>
                <option value="BUY">BUY</option>
                <option value="SELL">SELL</option>
              </select>

              <label>Price (integer ticks)</label>
              <input
                type="number"
                name="price"
                min="1"
                step="1"
                placeholder="Enter price in ticks (e.g. 250)"
                required
              />

              <label>Quantity</label>
              <input
                type="number"
                name="quantity"
                min="1"
                step="1"
                placeholder="Enter quantity"
                required
              />

              <button type="submit">Place Order</button>
            </form>

            {message && <p role="status">{message}</p>}
          </div>

          {/* Market Information */}
          <MarketInfo
            bestBid={bestBid}
            bestAsk={bestAsk}
            spread={spread}
            totalTrades={trades.length}
            activeOrders={activeOrders.length}
          />

          {/* Order Book (with Order Status & Order ID search) */}
          <OrderBook bids={enrichedBids} asks={enrichedAsks} />

          {/* Order Cancellation */}
          <OrderCancellation orders={activeOrders} onCancel={handleCancelOrder} />

          {/* Trade History */}
          <TradeHistory trades={trades} />

          {/* Historical Trading Analytics & Order Tracking (H2 Database) */}
          <HistoricalAnalytics
            orders={orderHistory}
            stats={stats}
            loading={loadingMarket}
          />

          {/* Engine Selection */}
          <EngineSelection />

          {/* Refresh */}
          <button
            onClick={async () => {
              await fetchTradingData();
              setMessage("Market and historical data refreshed!");
            }}
            disabled={loadingMarket}
          >
            {loadingMarket ? "Refreshing..." : "Refresh Market Data"}
          </button>
        </>
      )}
    </div>
  );
}

export default Home;
