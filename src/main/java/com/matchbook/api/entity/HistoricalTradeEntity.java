package com.matchbook.api.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * Persistent record of every executed trade produced by the matching engine.
 */
@Entity
@Table(name = "historical_trades")
public class HistoricalTradeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "buy_order_id", nullable = false, updatable = false)
    private long buyOrderId;

    @Column(name = "sell_order_id", nullable = false, updatable = false)
    private long sellOrderId;

    @Column(name = "price", nullable = false, updatable = false)
    private int price;

    @Column(name = "quantity", nullable = false, updatable = false)
    private int quantity;

    @Column(name = "resting_partial_fill", nullable = false, updatable = false)
    private boolean restingPartialFill;

    @Column(name = "executed_at", nullable = false, updatable = false)
    private Instant executedAt;

    protected HistoricalTradeEntity() {
        // Required by JPA
    }

    public HistoricalTradeEntity(
            long buyOrderId,
            long sellOrderId,
            int price,
            int quantity,
            boolean restingPartialFill,
            Instant executedAt) {
        this.buyOrderId = buyOrderId;
        this.sellOrderId = sellOrderId;
        this.price = price;
        this.quantity = quantity;
        this.restingPartialFill = restingPartialFill;
        this.executedAt = executedAt;
    }

    public Long getId() {
        return id;
    }

    public long getBuyOrderId() {
        return buyOrderId;
    }

    public long getSellOrderId() {
        return sellOrderId;
    }

    public int getPrice() {
        return price;
    }

    public int getQuantity() {
        return quantity;
    }

    public boolean isRestingPartialFill() {
        return restingPartialFill;
    }

    public Instant getExecutedAt() {
        return executedAt;
    }
}
