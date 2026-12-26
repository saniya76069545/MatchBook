import React, { useState } from "react";
import "./OrderForm.css";

function OrderForm() {
  const [order, setOrder] = useState({
    orderId: "",
    side: "BUY",
    price: "",
    quantity: ""
  });

  const handleChange = (e) => {
    setOrder({
      ...order,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (
      !order.orderId.trim() ||
      !order.price ||
      !order.quantity ||
      Number(order.price) <= 0 ||
      Number(order.quantity) <= 0
    ) {
      alert("Please enter valid order details");
      return;
    }

    alert("Order submitted successfully!");

    console.log("Order Details:", order);

    setOrder({
      orderId: "",
      side: "BUY",
      price: "",
      quantity: ""
    });
  };

  return (
    <div className="order-form-container">
      <h2>Place Your Order</h2>

      <form onSubmit={handleSubmit}>
        <label>Order ID</label>
        <input
          type="text"
          name="orderId"
          value={order.orderId}
          onChange={handleChange}
          placeholder="Enter Order ID"
        />

        <label>Order Type</label>
        <select
          name="side"
          value={order.side}
          onChange={handleChange}
        >
          <option value="BUY">BUY</option>
          <option value="SELL">SELL</option>
        </select>

        <label>Price</label>
        <input
          type="number"
          name="price"
          value={order.price}
          onChange={handleChange}
          placeholder="Enter Price"
          min="0.01"
          step="any"
        />

        <label>Quantity</label>
        <input
          type="number"
          name="quantity"
          value={order.quantity}
          onChange={handleChange}
          placeholder="Enter Quantity"
          min="1"
          step="1"
        />

        <button type="submit">
          Submit Order
        </button>
      </form>
    </div>
  );
}

export default OrderForm;