package com.matchbook.api.dto;

import java.util.List;

/**
 * Side-by-side comparison of Naive and Optimized engine results for one event size.
 *
 * <p>Fields that cannot be computed (for example, when one engine's row is missing or a
 * denominator is zero) are returned as {@code null} rather than {@code 0} so missing data
 * is never confused with a measured zero value.
 */
public record BenchmarkComparisonResponse(
        int events,
        int activeScale,
        boolean complete,
        List<String> missingEngines,
        BenchmarkEngineMetricsResponse naive,
        BenchmarkEngineMetricsResponse optimized,
        Double speedupMultiplier,
        Double speedupPercent,
        Double throughputRatio,
        Double latencyReductionPercent,
        Double memoryOverheadMb,
        Double memoryRatio,
        boolean correctnessVerified,
        String correctnessStatus,
        String correctnessDetails
) {
}
