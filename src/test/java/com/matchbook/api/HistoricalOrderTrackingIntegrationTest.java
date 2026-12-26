package com.matchbook.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.matchbook.api.dto.HistoricalOrderResponse;
import com.matchbook.api.dto.HistoricalStatsResponse;
import com.matchbook.api.dto.OrderRequest;
import com.matchbook.api.entity.OrderExecutionStatus;
import com.matchbook.api.exception.DuplicateOrderException;
import com.matchbook.api.service.HistoricalOrderService;
import com.matchbook.api.service.MatchingEngineService;
import com.matchbook.model.OrderSide;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class HistoricalOrderTrackingIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private MatchingEngineService matchingEngineService;

    @Autowired
    private HistoricalOrderService historicalOrderService;

    @Test
    void tracksBuySellPartialFillFullFillAndCancellation() {
        // 1. Resting SELL order: 10 units @ 100
        matchingEngineService.submitOrder(new OrderRequest(1001L, OrderSide.SELL, 100, 10));

        // 2. Partial match BUY order: 4 units @ 105 -> fills 4 of 1001 at 100
        matchingEngineService.submitOrder(new OrderRequest(1002L, OrderSide.BUY, 105, 4));

        HistoricalOrderResponse sellAfterPartial = historicalOrderService.getOrderById(1001L).orElseThrow();
        assertEquals(OrderExecutionStatus.PARTIALLY_FILLED, sellAfterPartial.status());
        assertEquals(4, sellAfterPartial.filledQuantity());
        assertEquals(6, sellAfterPartial.remainingQuantity());

        HistoricalOrderResponse buyFilled = historicalOrderService.getOrderById(1002L).orElseThrow();
        assertEquals(OrderExecutionStatus.FILLED, buyFilled.status());
        assertEquals(0, buyFilled.remainingQuantity());

        // 3. Another BUY order that rests: 8 units @ 95 (will be cancelled)
        matchingEngineService.submitOrder(new OrderRequest(1003L, OrderSide.BUY, 95, 8));
        assertTrue(matchingEngineService.cancelOrder(1003L));

        HistoricalOrderResponse cancelledBuy = historicalOrderService.getOrderById(1003L).orElseThrow();
        assertEquals(OrderExecutionStatus.CANCELLED, cancelledBuy.status());
        assertEquals(8, cancelledBuy.remainingQuantity());

        // 4. Duplicate ID rejected
        assertThrows(DuplicateOrderException.class,
                () -> matchingEngineService.submitOrder(new OrderRequest(1001L, OrderSide.BUY, 99, 1)));

        // 5. Filtering works
        List<HistoricalOrderResponse> buys =
                historicalOrderService.getOrderHistory(OrderSide.BUY, null, null);
        assertEquals(2, buys.size());
        List<HistoricalOrderResponse> partials =
                historicalOrderService.getOrderHistory(null, OrderExecutionStatus.PARTIALLY_FILLED, null);
        assertEquals(1, partials.size());
        assertEquals(1001L, partials.get(0).orderId());

        // 6. Verify aggregated stats
        HistoricalStatsResponse stats = historicalOrderService.getStatistics();
        assertEquals(3, stats.totalOrders());
        assertEquals(2, stats.totalBuyOrders());
        assertEquals(1, stats.totalSellOrders());
        assertEquals(0, stats.activeOrders());
        assertEquals(1, stats.partiallyFilledOrders());
        assertEquals(1, stats.filledOrders());
        assertEquals(1, stats.cancelledOrders());
        assertEquals(1, stats.completedTrades());
        assertEquals(1, stats.partialFillEvents());
        assertEquals(4, stats.totalVolume());
        assertEquals(400, stats.totalNotionalValue());
        assertEquals(100.0, stats.averageTradePrice());
        assertEquals(4.0, stats.averageTradeQuantity());
        assertEquals(22, stats.totalSubmittedQuantity());
        assertEquals(8, stats.totalFilledQuantity());
    }

    @Test
    void restEndpointsPersistOrdersRejectDuplicatesAndServeHistory() throws Exception {
        // Submit resting SELL
        mockMvc.perform(post("/api/orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":2001,\"side\":\"SELL\",\"price\":250,\"quantity\":10}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        // Duplicate Order ID returns 409 Conflict
        mockMvc.perform(post("/api/orders")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":2001,\"side\":\"BUY\",\"price\":250,\"quantity\":5}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false));

        // Cancel existing order
        mockMvc.perform(delete("/api/orders/2001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Lookup by ID shows CANCELLED
        mockMvc.perform(get("/api/orders/history/2001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderId").value(2001))
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        // Stats endpoint reflects cancelled SELL order
        mockMvc.perform(get("/api/orders/history/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalOrders").value(1))
                .andExpect(jsonPath("$.totalSellOrders").value(1))
                .andExpect(jsonPath("$.cancelledOrders").value(1));

        // Unknown historical order returns 404
        mockMvc.perform(get("/api/orders/history/99999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false));

        // Trade history returns valid JSON array
        mockMvc.perform(get("/api/trades/history"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());
    }
}
