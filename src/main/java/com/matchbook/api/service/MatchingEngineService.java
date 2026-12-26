package com.matchbook.api.service;

import com.matchbook.api.dto.MarketSummaryResponse;
import com.matchbook.api.dto.OrderBookResponse;
import com.matchbook.api.dto.OrderRequest;
import com.matchbook.api.dto.OrderResponse;
import com.matchbook.api.dto.TradeResponse;
import com.matchbook.api.entity.HistoricalOrderEntity;
import com.matchbook.api.exception.DuplicateOrderException;
import com.matchbook.engine.MatchingEngine;
import com.matchbook.model.Order;
import com.matchbook.model.Trade;
import jakarta.annotation.PostConstruct;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class MatchingEngineService {

    private final MatchingEngine engine;
    private final HistoricalOrderService historicalOrderService;
    private long nextTimestamp = 1;

    public MatchingEngineService(
            MatchingEngine engine,
            HistoricalOrderService historicalOrderService) {
        this.engine = engine;
        this.historicalOrderService = historicalOrderService;
    }

    @PostConstruct
    synchronized void restoreOpenOrders() {
        List<HistoricalOrderEntity> openOrders = historicalOrderService.findOpenOrdersForReplay();
        for (HistoricalOrderEntity entity : openOrders) {
            // Replaying open non-crossing orders restores the resting book after restarts.
            Order restored = new Order(
                    entity.getOrderId(),
                    entity.getSide(),
                    entity.getPrice(),
                    entity.getRemainingQuantity(),
                    entity.getSequenceTimestamp()
            );
            engine.submit(restored);
        }
        nextTimestamp = historicalOrderService.getNextTimestamp();
    }

    public synchronized OrderResponse submitOrder(OrderRequest request) {
        if (historicalOrderService.orderIdExists(request.id())) {
            throw new DuplicateOrderException(request.id());
        }

        Order order = new Order(
                request.id(),
                request.side(),
                request.price(),
                request.quantity(),
                nextTimestamp++
        );

        List<Trade> executedTrades = engine.submit(order);
        historicalOrderService.recordSubmission(order, executedTrades);

        return OrderResponse.from(order);
    }

    public synchronized boolean cancelOrder(long orderId) {
        boolean cancelled = engine.cancel(orderId);
        if (cancelled) {
            historicalOrderService.recordCancellation(orderId);
        }
        return cancelled;
    }

    public synchronized OrderBookResponse getOrderBook() {
        return OrderBookResponse.from(engine.orderBook());
    }

    public synchronized List<TradeResponse> getTrades() {
        return engine.trades()
                .stream()
                .map(TradeResponse::from)
                .toList();
    }

    public synchronized MarketSummaryResponse getMarketSummary() {
        return MarketSummaryResponse.from(
                engine.bestBid(),
                engine.bestAsk()
        );
    }
}