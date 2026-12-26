package com.matchbook.api.entity;

/**
 * Execution lifecycle status stored for historical orders.
 *
 * <p>Unlike {@link com.matchbook.model.OrderStatus}, this enum separates untouched
 * {@code ACTIVE} orders from {@code PARTIALLY_FILLED} orders for analytics and reporting.
 */
public enum OrderExecutionStatus {
    ACTIVE,
    PARTIALLY_FILLED,
    FILLED,
    CANCELLED
}
