package com.matchbook.api.dto;

/**
 * Raw benchmark metrics for a single engine row read from benchmark.csv.
 *
 * <p>Note: CSV column {@code peak_memory_mb} records retained heap memory after
 * {@code System.gc()} at the end of the benchmark stream (see {@code EngineRun}).
 */
public record BenchmarkEngineMetricsResponse(
        int events,
        int activeScale,
        String engine,
        int runs,
        double avgTotalMs,
        double minTotalMs,
        double maxTotalMs,
        double avgLatencyNs,
        double throughputEventsPerSec,
        double avgInsertionNs,
        double avgMatchingNs,
        double avgCancellationNs,
        double peakMemoryMb,
        int trades,
        int partialFills,
        int cancellations,
        int maxActiveOrders
) {
}
