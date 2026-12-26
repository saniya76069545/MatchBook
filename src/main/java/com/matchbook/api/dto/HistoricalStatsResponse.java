package com.matchbook.api.dto;

import java.util.Map;

/**
 * Aggregated historical trading and execution analytics computed from persisted orders and trades.
 */
public record HistoricalStatsResponse(
        long totalOrders,
        long totalBuyOrders,
        long totalSellOrders,
        long activeOrders,
        long partiallyFilledOrders,
        long filledOrders,
        long cancelledOrders,
        long completedTrades,
        long partialFillEvents,
        long totalVolume,
        long totalNotionalValue,
        Double averageTradePrice,
        Double averageTradeQuantity,
        Double fillRatePercent,
        long totalSubmittedQuantity,
        long totalFilledQuantity,
        Map<String, Long> buyOrdersByStatus,
        Map<String, Long> sellOrdersByStatus
) {
}
