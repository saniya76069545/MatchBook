package com.matchbook.api.dto;

import com.matchbook.api.entity.HistoricalOrderEntity;
import com.matchbook.api.entity.OrderExecutionStatus;
import com.matchbook.model.OrderSide;
import java.time.Instant;

public record HistoricalOrderResponse(
        long orderId,
        OrderSide side,
        int price,
        int originalQuantity,
        int filledQuantity,
        int remainingQuantity,
        long sequenceTimestamp,
        OrderExecutionStatus status,
        Instant createdAt,
        Instant updatedAt
) {
    public static HistoricalOrderResponse from(HistoricalOrderEntity entity) {
        return new HistoricalOrderResponse(
                entity.getOrderId(),
                entity.getSide(),
                entity.getPrice(),
                entity.getOriginalQuantity(),
                entity.getOriginalQuantity() - entity.getRemainingQuantity(),
                entity.getRemainingQuantity(),
                entity.getSequenceTimestamp(),
                entity.getExecutionStatus(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }
}
