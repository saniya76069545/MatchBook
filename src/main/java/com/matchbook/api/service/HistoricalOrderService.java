package com.matchbook.api.service;

import com.matchbook.api.dto.HistoricalOrderResponse;
import com.matchbook.api.dto.HistoricalStatsResponse;
import com.matchbook.api.dto.HistoricalTradeResponse;
import com.matchbook.api.entity.HistoricalOrderEntity;
import com.matchbook.api.entity.HistoricalTradeEntity;
import com.matchbook.api.entity.OrderExecutionStatus;
import com.matchbook.api.repository.HistoricalOrderRepository;
import com.matchbook.api.repository.HistoricalTradeRepository;
import com.matchbook.model.Order;
import com.matchbook.model.OrderSide;
import com.matchbook.model.OrderStatus;
import com.matchbook.model.Trade;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Persists and analyzes historical BUY/SELL orders and executed trades in the H2 database.
 */
@Service
public class HistoricalOrderService {

    private final HistoricalOrderRepository orderRepository;
    private final HistoricalTradeRepository tradeRepository;

    public HistoricalOrderService(
            HistoricalOrderRepository orderRepository,
            HistoricalTradeRepository tradeRepository) {
        this.orderRepository = orderRepository;
        this.tradeRepository = tradeRepository;
    }

    @Transactional(readOnly = true)
    public boolean orderIdExists(long orderId) {
        return orderRepository.existsById(orderId);
    }

    @Transactional(readOnly = true)
    public long getNextTimestamp() {
        return orderRepository.findMaxSequenceTimestamp().orElse(0L) + 1L;
    }

    @Transactional(readOnly = true)
    public List<HistoricalOrderEntity> findOpenOrdersForReplay() {
        return orderRepository.findByExecutionStatusInOrderBySequenceTimestampAsc(
                List.of(OrderExecutionStatus.ACTIVE, OrderExecutionStatus.PARTIALLY_FILLED));
    }

    @Transactional
    public HistoricalOrderEntity recordSubmission(Order incomingOrder, List<Trade> trades) {
        Instant now = Instant.now();
        OrderExecutionStatus incomingStatus = deriveStatus(incomingOrder);
        HistoricalOrderEntity incomingEntity = new HistoricalOrderEntity(
                incomingOrder.getId(),
                incomingOrder.getSide(),
                incomingOrder.getPrice(),
                incomingOrder.getOriginalQuantity(),
                incomingOrder.getRemainingQuantity(),
                incomingOrder.getTimestamp(),
                incomingStatus,
                now,
                now
        );
        orderRepository.save(incomingEntity);

        for (Trade trade : trades) {
            long restingOrderId = incomingOrder.getSide() == OrderSide.BUY
                    ? trade.sellOrderId()
                    : trade.buyOrderId();
            boolean restingPartialFill = false;

            Optional<HistoricalOrderEntity> restingOpt = orderRepository.findById(restingOrderId);
            if (restingOpt.isPresent()) {
                HistoricalOrderEntity resting = restingOpt.get();
                resting.applyFill(trade.quantity(), now);
                restingPartialFill = resting.getRemainingQuantity() > 0;
                orderRepository.save(resting);
            }

            tradeRepository.save(new HistoricalTradeEntity(
                    trade.buyOrderId(),
                    trade.sellOrderId(),
                    trade.price(),
                    trade.quantity(),
                    restingPartialFill,
                    now
            ));
        }

        return incomingEntity;
    }

    @Transactional
    public void recordCancellation(long orderId) {
        orderRepository.findById(orderId).ifPresent(entity -> {
            entity.markCancelled(Instant.now());
            orderRepository.save(entity);
        });
    }

    @Transactional(readOnly = true)
    public List<HistoricalOrderResponse> getOrderHistory(
            OrderSide side,
            OrderExecutionStatus status,
            Long orderId) {
        if (orderId != null) {
            return orderRepository.findById(orderId)
                    .filter(order -> side == null || order.getSide() == side)
                    .filter(order -> status == null || order.getExecutionStatus() == status)
                    .map(HistoricalOrderResponse::from)
                    .stream()
                    .toList();
        }

        List<HistoricalOrderEntity> entities;
        if (side != null && status != null) {
            entities = orderRepository.findBySideAndExecutionStatusOrderBySequenceTimestampDesc(
                    side, status);
        } else if (side != null) {
            entities = orderRepository.findBySideOrderBySequenceTimestampDesc(side);
        } else if (status != null) {
            entities = orderRepository.findByExecutionStatusOrderBySequenceTimestampDesc(status);
        } else {
            entities = orderRepository.findAllByOrderBySequenceTimestampDesc();
        }

        return entities.stream().map(HistoricalOrderResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public Optional<HistoricalOrderResponse> getOrderById(long orderId) {
        return orderRepository.findById(orderId).map(HistoricalOrderResponse::from);
    }

    @Transactional(readOnly = true)
    public List<HistoricalTradeResponse> getTradeHistory() {
        return tradeRepository.findAllByOrderByExecutedAtDescIdDesc()
                .stream()
                .map(HistoricalTradeResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public HistoricalStatsResponse getStatistics() {
        List<HistoricalOrderEntity> orders = orderRepository.findAll();
        List<HistoricalTradeEntity> trades = tradeRepository.findAll();

        long totalBuy = 0;
        long totalSell = 0;
        long active = 0;
        long partiallyFilled = 0;
        long filled = 0;
        long cancelled = 0;
        long totalSubmittedQty = 0;
        long totalFilledQty = 0;

        Map<String, Long> buyByStatus = emptyStatusMap();
        Map<String, Long> sellByStatus = emptyStatusMap();

        for (HistoricalOrderEntity order : orders) {
            totalSubmittedQty += order.getOriginalQuantity();
            totalFilledQty += order.getOriginalQuantity() - order.getRemainingQuantity();

            String statusKey = order.getExecutionStatus().name();
            if (order.getSide() == OrderSide.BUY) {
                totalBuy++;
                buyByStatus.merge(statusKey, 1L, Long::sum);
            } else {
                totalSell++;
                sellByStatus.merge(statusKey, 1L, Long::sum);
            }

            switch (order.getExecutionStatus()) {
                case ACTIVE -> active++;
                case PARTIALLY_FILLED -> partiallyFilled++;
                case FILLED -> filled++;
                case CANCELLED -> cancelled++;
            }
        }

        long totalVolume = 0;
        long totalNotional = 0;
        long partialFillEvents = 0;
        for (HistoricalTradeEntity trade : trades) {
            totalVolume += trade.getQuantity();
            totalNotional += (long) trade.getPrice() * trade.getQuantity();
            if (trade.isRestingPartialFill()) {
                partialFillEvents++;
            }
        }

        Double avgTradePrice = totalVolume > 0
                ? round((double) totalNotional / totalVolume, 2)
                : null;
        Double avgTradeQty = !trades.isEmpty()
                ? round((double) totalVolume / trades.size(), 2)
                : null;
        Double fillRate = totalSubmittedQty > 0
                ? round((double) totalFilledQty / totalSubmittedQty * 100.0, 2)
                : null;

        return new HistoricalStatsResponse(
                orders.size(),
                totalBuy,
                totalSell,
                active,
                partiallyFilled,
                filled,
                cancelled,
                trades.size(),
                partialFillEvents,
                totalVolume,
                totalNotional,
                avgTradePrice,
                avgTradeQty,
                fillRate,
                totalSubmittedQty,
                totalFilledQty,
                buyByStatus,
                sellByStatus
        );
    }

    private static OrderExecutionStatus deriveStatus(Order order) {
        if (order.getStatus() == OrderStatus.CANCELLED) {
            return OrderExecutionStatus.CANCELLED;
        }
        if (order.getStatus() == OrderStatus.FILLED || order.getRemainingQuantity() == 0) {
            return OrderExecutionStatus.FILLED;
        }
        if (order.getRemainingQuantity() < order.getOriginalQuantity()) {
            return OrderExecutionStatus.PARTIALLY_FILLED;
        }
        return OrderExecutionStatus.ACTIVE;
    }

    private static Map<String, Long> emptyStatusMap() {
        Map<String, Long> map = new LinkedHashMap<>();
        for (OrderExecutionStatus status : OrderExecutionStatus.values()) {
            map.put(status.name(), 0L);
        }
        return map;
    }

    private static double round(double value, int scale) {
        return BigDecimal.valueOf(value).setScale(scale, RoundingMode.HALF_UP).doubleValue();
    }
}
