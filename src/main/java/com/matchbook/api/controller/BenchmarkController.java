package com.matchbook.api.controller;

import com.matchbook.api.dto.BenchmarkEngineMetricsResponse;
import com.matchbook.api.dto.BenchmarkHistoryResponse;
import com.matchbook.api.dto.BenchmarkSummaryResponse;
import com.matchbook.api.service.BenchmarkService;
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
 * Exposes actual benchmark results read from {@code benchmark-results/benchmark.csv}.
 */
@RestController
@RequestMapping("/api/benchmarks")
public class BenchmarkController {

    private final BenchmarkService service;

    public BenchmarkController(BenchmarkService service) {
        this.service = service;
    }

    /** Returns paired Naive vs. Optimized comparisons, speedup metrics, and verification status. */
    @GetMapping
    public BenchmarkSummaryResponse getBenchmarks() {
        return service.getSummary();
    }

    /** Returns the flat list of raw engine rows parsed from benchmark.csv. */
    @GetMapping("/raw")
    public List<BenchmarkEngineMetricsResponse> getRawBenchmarks() {
        return service.getRawResults();
    }

    /** Compares two saved CSV snapshots inside benchmark-results/ (baseline vs. current). */
    @GetMapping("/history")
    public BenchmarkHistoryResponse getBenchmarkHistory(
            @RequestParam(value = "baseline", required = false) String baseline,
            @RequestParam(value = "current", required = false) String current) {
        return service.compareSnapshots(baseline, current);
    }

    /** Returns the paired comparison for a single event count, or 404 if not yet measured. */
    @GetMapping("/{events}")
    public ResponseEntity<?> getBenchmarkByEvents(@PathVariable("events") int events) {
        return service.getComparisonByEvents(events)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of(
                                "success", false,
                                "message", "No benchmark results found for " + events + " events."
                        )));
    }
}