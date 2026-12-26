package com.matchbook.api.repository;

import com.matchbook.api.entity.HistoricalTradeEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface HistoricalTradeRepository extends JpaRepository<HistoricalTradeEntity, Long> {

    List<HistoricalTradeEntity> findAllByOrderByExecutedAtDescIdDesc();
}
