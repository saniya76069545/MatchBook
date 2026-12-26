package com.matchbook.api.entity;

import com.matchbook.model.OrderSide;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * Persistent record of every BUY and SELL order submitted through the API.
 *
 * <p>{@code orderId} is the primary key so the database also enforces uniqueness.
 */
@Entity
@Table(name = "historical_orders")
public class HistoricalOrderEntity {

    @Id
    @Column(name = "order_id", nullable = false, updatable = false)
    private Long orderId;

    @Enumerated(EnumType.STRING)
    @Column(name = "side", nullable = false, length = 8, updatable = false)
    private OrderSide side;

    @Column(name = "price", nullable = false, updatable = false)
    private int price;

    @Column(name = "original_quantity", nullable = false, updatable = false)
    private int originalQuantity;

    @Column(name = "remaining_quantity", nullable = false)
    private int remainingQuantity;

    @Column(name = "sequence_timestamp", nullable = false, updatable = false)
    private long sequenceTimestamp;

    @Enumerated(EnumType.STRING)
    @Column(name = "execution_status", nullable = false, length = 20)
    private OrderExecutionStatus executionStatus;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected HistoricalOrderEntity() {
        // Required by JPA
    }

    public HistoricalOrderEntity(
            Long orderId,
            OrderSide side,
            int price,
            int originalQuantity,
            int remainingQuantity,
            long sequenceTimestamp,
            OrderExecutionStatus executionStatus,
            Instant createdAt,
            Instant updatedAt) {
        this.orderId = orderId;
        this.side = side;
        this.price = price;
        this.originalQuantity = originalQuantity;
        this.remainingQuantity = remainingQuantity;
        this.sequenceTimestamp = sequenceTimestamp;
        this.executionStatus = executionStatus;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public void applyFill(int fillQuantity, Instant when) {
        int nextRemaining = Math.max(0, this.remainingQuantity - fillQuantity);
        this.remainingQuantity = nextRemaining;
        if (nextRemaining == 0) {
            this.executionStatus = OrderExecutionStatus.FILLED;
        } else if (nextRemaining < this.originalQuantity) {
            this.executionStatus = OrderExecutionStatus.PARTIALLY_FILLED;
        }
        this.updatedAt = when;
    }

    public void markCancelled(Instant when) {
        this.executionStatus = OrderExecutionStatus.CANCELLED;
        this.updatedAt = when;
    }

    public Long getOrderId() {
        return orderId;
    }

    public OrderSide getSide() {
        return side;
    }

    public int getPrice() {
        return price;
    }

    public int getOriginalQuantity() {
        return originalQuantity;
    }

    public int getRemainingQuantity() {
        return remainingQuantity;
    }

    public long getSequenceTimestamp() {
        return sequenceTimestamp;
    }

    public OrderExecutionStatus getExecutionStatus() {
        return executionStatus;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
