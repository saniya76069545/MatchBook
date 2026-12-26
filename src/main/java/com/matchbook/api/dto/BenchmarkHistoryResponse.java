package com.matchbook.api.dto;

import java.util.List;

/**
 * Response returned by {@code GET /api/benchmarks/history} comparing two saved benchmark CSVs.
 */
public record BenchmarkHistoryResponse(
        boolean available,
        String status,
        String message,
        String baselineFile,
        String currentFile,
        List<String> availableSnapshots,
        List<BenchmarkDeltaEntry> comparisons
) {
    public record BenchmarkDeltaEntry(
            int events,
            int activeScale,
            String engine,
            int baselineRuns,
            int currentRuns,
            double baselineAvgTotalMs,
            double currentAvgTotalMs,
            Double totalTimeChangePercent,
            double baselineThroughput,
            double currentThroughput,
            Double throughputChangePercent,
            double baselineLatencyNs,
            double currentLatencyNs,
            Double latencyChangePercent,
            double baselineMemoryMb,
            double currentMemoryMb,
            Double memoryChangeMb,
            String trend
    ) {
    }
}
