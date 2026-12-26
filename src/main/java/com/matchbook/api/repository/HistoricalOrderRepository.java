package com.matchbook.api.repository;

import com.matchbook.api.entity.HistoricalOrderEntity;
import com.matchbook.api.entity.OrderExecutionStatus;
import com.matchbook.model.OrderSide;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface HistoricalOrderRepository extends JpaRepository<HistoricalOrderEntity, Long> {

    List<HistoricalOrderEntity> findAllByOrderBySequenceTimestampDesc();

    List<HistoricalOrderEntity> findByExecutionStatusInOrderBySequenceTimestampAsc(
            List<OrderExecutionStatus> statuses);

    List<HistoricalOrderEntity> findBySideOrderBySequenceTimestampDesc(OrderSide side);

    List<HistoricalOrderEntity> findByExecutionStatusOrderBySequenceTimestampDesc(
            OrderExecutionStatus status);

    List<HistoricalOrderEntity> findBySideAndExecutionStatusOrderBySequenceTimestampDesc(
            OrderSide side, OrderExecutionStatus status);

    @Query("SELECT MAX(o.sequenceTimestamp) FROM HistoricalOrderEntity o")
    Optional<Long> findMaxSequenceTimestamp();
}
