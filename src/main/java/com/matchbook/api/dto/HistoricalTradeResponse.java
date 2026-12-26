package com.matchbook.api.dto;

import com.matchbook.api.entity.HistoricalTradeEntity;
import java.time.Instant;

public record HistoricalTradeResponse(
        long id,
        long buyOrderId,
        long sellOrderId,
        int price,
        int quantity,
        long notionalValue,
        boolean restingPartialFill,
        Instant executedAt
) {
    public static HistoricalTradeResponse from(HistoricalTradeEntity entity) {
        return new HistoricalTradeResponse(
                entity.getId(),
                entity.getBuyOrderId(),
                entity.getSellOrderId(),
                entity.getPrice(),
                entity.getQuantity(),
                (long) entity.getPrice() * entity.getQuantity(),
                entity.isRestingPartialFill(),
                entity.getExecutedAt()
        );
    }
}
