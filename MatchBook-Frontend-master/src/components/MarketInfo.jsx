import React from "react";
import "./MarketInfo.css";

function MarketInfo({
  bestBid = null,
  bestAsk = null,
  totalTrades = 0,
  activeOrders = 0
}) {
  const spread =
    bestBid !== null && bestAsk !== null
      ? bestAsk - bestBid
      : "N/A";

  const marketData = [
    { label: "Best Bid", value: bestBid ?? "N/A" },
    { label: "Best Ask", value: bestAsk ?? "N/A" },
    { label: "Bid-Ask Spread", value: spread },
    { label: "Total Executed Trades", value: totalTrades },
    { label: "Active Orders", value: activeOrders }
  ];

  return (
    <section className="market-info-container">
      <h2>Market Information</h2>

      <div className="market-info-grid">
        {marketData.map((item) => (
          <div className="market-info-card" key={item.label}>
            <h3>{item.label}</h3>
            <p>{item.value}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default MarketInfo;