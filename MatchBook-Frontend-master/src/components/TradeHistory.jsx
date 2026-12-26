import "./TradeHistory.css";

function formatExecutedAt(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
}

function TradeHistory({ trades = [] }) {
  return (
    <div className="trade-history-container">
      <h2>Trade History</h2>

      <table>
        <thead>
          <tr>
            <th>Trade ID</th>
            <th>Buy Order ID</th>
            <th>Sell Order ID</th>
            <th>Price</th>
            <th>Quantity</th>
            <th>Fill Type</th>
            <th>Executed At</th>
          </tr>
        </thead>

        <tbody>
          {trades.length > 0 ? (
            trades.map((trade, index) => (
              <tr key={trade.id ?? trade.tradeId ?? index}>
                <td>{trade.id ?? trade.tradeId ?? index + 1}</td>
                <td>{trade.buyOrderId ?? (trade.side === "BUY" ? trade.orderId : "—")}</td>
                <td>{trade.sellOrderId ?? (trade.side === "SELL" ? trade.orderId : "—")}</td>
                <td>{trade.price}</td>
                <td>{trade.quantity}</td>
                <td>{trade.restingPartialFill ? "Partial Fill" : "Full Fill"}</td>
                <td>{formatExecutedAt(trade.executedAt ?? trade.date)}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan="7">No trades available</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default TradeHistory;
