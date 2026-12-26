package com.matchbook.api.dto;

import java.util.List;

/**
 * Top-level API response returned by {@code GET /api/benchmarks}.
 *
 * <p>Includes file availability status, completed vs. missing configured benchmark sizes,
 * paired Naive/Optimized comparisons, correctness status, and any parse warnings.
 */
public record BenchmarkSummaryResponse(
        boolean available,
        String status,
        String message,
        String sourceFile,
        String lastUpdated,
        String memoryMetricNote,
        String correctnessNote,
        boolean allVerified,
        List<Integer> configuredSizes,
        List<Integer> completedSizes,
        List<Integer> missingSizes,
        List<String> warnings,
        List<BenchmarkComparisonResponse> comparisons
) {
}
