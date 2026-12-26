package com.matchbook.api.controller;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.matchbook.api.dto.BenchmarkComparisonResponse;
import com.matchbook.api.dto.BenchmarkEngineMetricsResponse;
import com.matchbook.api.dto.BenchmarkHistoryResponse;
import com.matchbook.api.dto.BenchmarkSummaryResponse;
import com.matchbook.api.service.BenchmarkService;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(BenchmarkController.class)
class BenchmarkControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private BenchmarkService service;

    @Test
    void returnsBenchmarkSummary() throws Exception {
        BenchmarkEngineMetricsResponse naive = new BenchmarkEngineMetricsResponse(
                10000, 1000, "naive", 5, 40.0, 35.0, 45.0, 4000.0, 250000,
                3000.0, 7000.0, 1500.0, 0.25, 5956, 2956, 1500, 1008);
        BenchmarkEngineMetricsResponse optimized = new BenchmarkEngineMetricsResponse(
                10000, 1000, "optimized", 5, 10.0, 8.0, 12.0, 1000.0, 1000000,
                1000.0, 1500.0, 500.0, 0.40, 5956, 2956, 1500, 1008);
        BenchmarkComparisonResponse comparison = new BenchmarkComparisonResponse(
                10000, 1000, true, List.of(), naive, optimized,
                4.0, 75.0, 4.0, 75.0, 0.15, 1.6,
                true, "VERIFIED", "Matched.");
        BenchmarkSummaryResponse summary = new BenchmarkSummaryResponse(
                true, "OK", "Loaded 1 comparison.", "benchmark-results/benchmark.csv",
                "2026-12-26T15:25:18Z", "retained heap note", "correctness note", true,
                List.of(10000, 50000, 100000, 500000, 1000000),
                List.of(10000),
                List.of(50000, 100000, 500000, 1000000),
                List.of(),
                List.of(comparison));

        when(service.getSummary()).thenReturn(summary);

        mockMvc.perform(get("/api/benchmarks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true))
                .andExpect(jsonPath("$.status").value("OK"))
                .andExpect(jsonPath("$.allVerified").value(true))
                .andExpect(jsonPath("$.comparisons[0].events").value(10000))
                .andExpect(jsonPath("$.comparisons[0].speedupMultiplier").value(4.0))
                .andExpect(jsonPath("$.comparisons[0].correctnessStatus").value("VERIFIED"));
    }

    @Test
    void returnsRawBenchmarkRows() throws Exception {
        BenchmarkEngineMetricsResponse row = new BenchmarkEngineMetricsResponse(
                10000, 1000, "naive", 5, 40.0, 35.0, 45.0, 4000.0, 250000,
                3000.0, 7000.0, 1500.0, 0.25, 5956, 2956, 1500, 1008);
        when(service.getRawResults()).thenReturn(List.of(row));

        mockMvc.perform(get("/api/benchmarks/raw"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].engine").value("naive"))
                .andExpect(jsonPath("$[0].events").value(10000));
    }

    @Test
    void returnsComparisonForMeasuredEventCount() throws Exception {
        BenchmarkComparisonResponse comparison = new BenchmarkComparisonResponse(
                500000, 100000, true, List.of(), null, null,
                1217.8, 99.92, 1216.6, 99.92, 14.61, 1.87,
                true, "VERIFIED", "Matched.");
        when(service.getComparisonByEvents(500000)).thenReturn(Optional.of(comparison));

        mockMvc.perform(get("/api/benchmarks/500000"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.events").value(500000))
                .andExpect(jsonPath("$.speedupMultiplier").value(1217.8));
    }

    @Test
    void returnsNotFoundForUnmeasuredEventCount() throws Exception {
        when(service.getComparisonByEvents(1000000)).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/benchmarks/1000000"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("No benchmark results found for 1000000 events."));
    }

    @Test
    void returnsBenchmarkHistoryComparison() throws Exception {
        BenchmarkHistoryResponse history = new BenchmarkHistoryResponse(
                true, "OK", "Compared 2 rows.", "benchmark.backup.csv", "benchmark.csv",
                List.of("benchmark.backup.csv", "benchmark.csv"), List.of());
        when(service.compareSnapshots("benchmark.backup.csv", "benchmark.csv")).thenReturn(history);

        mockMvc.perform(get("/api/benchmarks/history")
                        .param("baseline", "benchmark.backup.csv")
                        .param("current", "benchmark.csv"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true))
                .andExpect(jsonPath("$.baselineFile").value("benchmark.backup.csv"))
                .andExpect(jsonPath("$.currentFile").value("benchmark.csv"));
    }
}
