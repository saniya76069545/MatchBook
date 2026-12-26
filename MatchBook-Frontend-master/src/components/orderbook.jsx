import { useState } from "react";
import "./orderbook.css";

function OrderBook({ bids = [], asks = [] }) {
  const [searchOrderId, setSearchOrderId] = useState("");
  const query = searchOrderId.trim();

  const matchesSearch = (order) => {
    if (!query) return false;
    return String(order.orderId ?? order.id ?? "").includes(query);
  };

  const renderRows = (orders, emptyLabel) => {
    if (orders.length === 0) {
      return (
        <tr>
          <td colSpan="4">{emptyLabel}</td>
        </tr>
      );
    }

    return orders.map((order) => {
      const id = order.orderId ?? order.id;
      const qty = order.remainingQuantity ?? order.quantity;
      const status = order.status || "ACTIVE";
      const highlighted = matchesSearch(order);
      return (
        <tr key={id} className={highlighted ? "orderbook-row-highlight" : ""}>
          <td>
            <strong>{id}</strong>
          </td>
          <td>{order.price}</td>
          <td>{qty}</td>
          <td>
            <span className={`ob-status ob-status-${status.toLowerCase()}`}>
              {status}
            </span>
          </td>
        </tr>
      );
    });
  };

  return (
    <div className="orderbook-container">
      <div className="orderbook-header">
        <h2>Order Book</h2>
        <div className="orderbook-search">
          <label htmlFor="orderbook-search-id">Locate Order ID:</label>
          <input
            id="orderbook-search-id"
            type="text"
            value={searchOrderId}
            onChange={(e) => setSearchOrderId(e.target.value)}
            placeholder="Search ID..."
          />
        </div>
      </div>

      <div className="orderbook-sections">
        {/* BUY Orders */}
        <div className="bids-section">
          <h3>Buy Orders (Bids)</h3>

          <table>
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Price</th>
                <th>Remaining Qty</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>{renderRows(bids, "No buy orders available")}</tbody>
          </table>
        </div>

        {/* SELL Orders */}
        <div className="asks-section">
          <h3>Sell Orders (Asks)</h3>

          <table>
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Price</th>
                <th>Remaining Qty</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>{renderRows(asks, "No sell orders available")}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default OrderBook;
