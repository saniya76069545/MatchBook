package com.matchbook.api.controller;

import com.matchbook.api.dto.HistoricalOrderResponse;
import com.matchbook.api.dto.HistoricalStatsResponse;
import com.matchbook.api.dto.HistoricalTradeResponse;
import com.matchbook.api.entity.OrderExecutionStatus;
import com.matchbook.api.service.HistoricalOrderService;
import com.matchbook.model.OrderSide;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes persisted historical orders, trades, and execution statistics backed by H2.
 */
@RestController
@RequestMapping("/api")
public class HistoryController {

    private final HistoricalOrderService historicalOrderService;

    public HistoryController(HistoricalOrderService historicalOrderService) {
        this.historicalOrderService = historicalOrderService;
    }

    @GetMapping("/orders/history")
    public List<HistoricalOrderResponse> getOrderHistory(
            @RequestParam(value = "side", required = false) OrderSide side,
            @RequestParam(value = "status", required = false) OrderExecutionStatus status,
            @RequestParam(value = "orderId", required = false) Long orderId) {
        return historicalOrderService.getOrderHistory(side, status, orderId);
    }

    @GetMapping("/orders/history/{id}")
    public ResponseEntity<?> getOrderById(@PathVariable("id") long id) {
        return historicalOrderService.getOrderById(id)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of(
                                "success", false,
                                "message", "Historical order " + id + " not found."
                        )));
    }

    @GetMapping("/orders/history/stats")
    public HistoricalStatsResponse getHistoricalStats() {
        return historicalOrderService.getStatistics();
    }

    @GetMapping("/trades/history")
    public List<HistoricalTradeResponse> getTradeHistory() {
        return historicalOrderService.getTradeHistory();
    }
}
