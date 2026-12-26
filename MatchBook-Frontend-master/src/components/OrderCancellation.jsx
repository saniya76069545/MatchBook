import React, { useState } from "react";
import "./OrderCancellation.css";

function OrderCancellation({ orders = [], onCancel }) {
  const [orderId, setOrderId] = useState("");
  const [message, setMessage] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);

  const handleCancel = async () => {
    if (!orderId.trim()) {
      setMessage("Please enter an Order ID.");
      return;
    }

    setIsCancelling(true);
    setMessage("");

    try {
      const success = await onCancel(Number(orderId));

      if (success) {
        setMessage("Order cancelled successfully!");
        setOrderId("");
      } else {
        setMessage(
          "Order could not be cancelled. Check the Order ID and try again."
        );
      }
    } catch (error) {
      setMessage(error.message || "Cancellation failed.");
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <section className="cancellation-container">
      <h2>Cancel Order</h2>

      <input
        type="number"
        min="1"
        value={orderId}
        onChange={(e) => setOrderId(e.target.value)}
        placeholder="Enter Order ID"
      />

      <button onClick={handleCancel} disabled={isCancelling}>
        {isCancelling ? "Cancelling..." : "Cancel Order"}
      </button>

      {message && <p role="status">{message}</p>}

      <h3>Active Orders</h3>

      {orders.length === 0 ? (
        <p>No active orders available.</p>
      ) : (
        <ul>
          {orders.map((order) => (
            <li key={order.orderId ?? order.id}>
              ID: {order.orderId ?? order.id} | Side: {order.side} |
              Price: {order.price} | Remaining Quantity:{" "}
              {order.quantity ?? order.remainingQuantity}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default OrderCancellation;