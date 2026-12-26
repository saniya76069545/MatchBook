package com.matchbook.api.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.matchbook.api.dto.BenchmarkComparisonResponse;
import com.matchbook.api.dto.BenchmarkHistoryResponse;
import com.matchbook.api.dto.BenchmarkSummaryResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class BenchmarkServiceTest {

    private static final String HEADER =
            "events,active_scale,engine,runs,avg_total_ms,min_total_ms,max_total_ms,"
                    + "avg_latency_ns,throughput_events_per_sec,avg_insertion_ns,"
                    + "avg_matching_ns,avg_cancellation_ns,peak_memory_mb,trades,"
                    + "partial_fills,cancellations,max_active_orders";

    @TempDir
    Path tempDir;

    @Test
    void loadsPairedResultsAndComputesMetricsDynamically() throws IOException {
        Path csv = writeCsv("paired.csv",
                HEADER,
                "10000,1000,naive,5,40.0,35.0,45.0,4000.0,250000,3000.0,7000.0,1500.0,0.25,5956,2956,1500,1008",
                "10000,1000,optimized,5,10.0,8.0,12.0,1000.0,1000000,1000.0,1500.0,500.0,0.40,5956,2956,1500,1008");

        BenchmarkService service = new BenchmarkService(csv.toString());
        BenchmarkSummaryResponse summary = service.getSummary();

        assertTrue(summary.available());
        assertEquals("OK", summary.status());
        assertTrue(summary.allVerified());
        assertEquals(List.of(10_000), summary.completedSizes());
        assertTrue(summary.missingSizes().contains(1_000_000));
        assertTrue(summary.warnings().isEmpty());

        BenchmarkComparisonResponse comparison = summary.comparisons().get(0);
        assertTrue(comparison.complete());
        assertTrue(comparison.correctnessVerified());
        assertEquals("VERIFIED", comparison.correctnessStatus());
        assertEquals(4.0, comparison.speedupMultiplier());
        assertEquals(75.0, comparison.speedupPercent());
        assertEquals(4.0, comparison.throughputRatio());
        assertEquals(75.0, comparison.latencyReductionPercent());
        assertEquals(0.15, comparison.memoryOverheadMb());
        assertEquals(1.6, comparison.memoryRatio());
    }

    @Test
    void handlesMissingCsvFileGracefully() {
        Path missing = tempDir.resolve("does-not-exist.csv");
        BenchmarkSummaryResponse summary = new BenchmarkService(missing.toString()).getSummary();

        assertFalse(summary.available());
        assertEquals("MISSING", summary.status());
        assertFalse(summary.allVerified());
        assertTrue(summary.completedSizes().isEmpty());
        assertEquals(summary.configuredSizes(), summary.missingSizes());
        assertTrue(summary.comparisons().isEmpty());
        assertNull(summary.lastUpdated());
    }

    @Test
    void handlesHeaderOnlyCsvGracefully() throws IOException {
        Path csv = writeCsv("empty.csv", HEADER);
        BenchmarkSummaryResponse summary = new BenchmarkService(csv.toString()).getSummary();

        assertFalse(summary.available());
        assertEquals("EMPTY", summary.status());
        assertTrue(summary.comparisons().isEmpty());
    }

    @Test
    void handlesIncompletePairWithNullDerivedMetrics() throws IOException {
        Path csv = writeCsv("incomplete.csv",
                HEADER,
                "50000,10000,naive,5,1400.0,1200.0,1600.0,28000.0,35714,24000.0,43000.0,12000.0,1.40,24798,14795,7500,10011");

        BenchmarkSummaryResponse summary = new BenchmarkService(csv.toString()).getSummary();

        assertTrue(summary.available());
        assertEquals("PARTIAL", summary.status());
        assertFalse(summary.allVerified());
        assertTrue(summary.completedSizes().isEmpty());

        BenchmarkComparisonResponse comparison = summary.comparisons().get(0);
        assertFalse(comparison.complete());
        assertEquals(List.of("optimized"), comparison.missingEngines());
        assertNotNull(comparison.naive());
        assertNull(comparison.optimized());
        assertNull(comparison.speedupMultiplier());
        assertNull(comparison.throughputRatio());
        assertNull(comparison.memoryOverheadMb());
        assertEquals("INCOMPLETE", comparison.correctnessStatus());
        assertFalse(comparison.correctnessVerified());
    }

    @Test
    void reportsMismatchWhenEngineCountsDiffer() throws IOException {
        Path csv = writeCsv("mismatch.csv",
                HEADER,
                "10000,1000,naive,5,40.0,35.0,45.0,4000.0,250000,3000.0,7000.0,1500.0,0.25,5956,2956,1500,1008",
                "10000,1000,optimized,5,10.0,8.0,12.0,1000.0,1000000,1000.0,1500.0,500.0,0.40,5955,2956,1500,1008");

        BenchmarkSummaryResponse summary = new BenchmarkService(csv.toString()).getSummary();

        assertTrue(summary.available());
        assertEquals("MISMATCH", summary.status());
        assertFalse(summary.allVerified());
        BenchmarkComparisonResponse comparison = summary.comparisons().get(0);
        assertFalse(comparison.correctnessVerified());
        assertEquals("MISMATCH", comparison.correctnessStatus());
        assertTrue(comparison.correctnessDetails().contains("trades"));
    }

    @Test
    void skipsMalformedRowsWithWarningAndStripsBom() throws IOException {
        Path csv = writeCsv("malformed.csv",
                "\uFEFF" + HEADER,
                "10000,1000,naive,5,40.0,35.0,45.0,4000.0,250000,3000.0,7000.0,1500.0,0.25,5956,2956,1500,1008",
                "bad,row,missing,cols",
                "10000,1000,optimized,5,10.0,8.0,12.0,1000.0,1000000,1000.0,1500.0,500.0,0.40,5956,2956,1500,1008");

        BenchmarkSummaryResponse summary = new BenchmarkService(csv.toString()).getSummary();

        assertTrue(summary.available());
        assertEquals("PARTIAL", summary.status());
        assertEquals(1, summary.warnings().size());
        assertTrue(summary.warnings().get(0).contains("Line 3"));
        assertEquals(1, summary.comparisons().size());
        assertTrue(summary.comparisons().get(0).correctnessVerified());
    }

    @Test
    void returnsErrorWhenRequiredColumnIsMissing() throws IOException {
        Path csv = writeCsv("bad-header.csv",
                "events,engine,avg_total_ms",
                "10000,naive,40.0");

        BenchmarkSummaryResponse summary = new BenchmarkService(csv.toString()).getSummary();

        assertFalse(summary.available());
        assertEquals("ERROR", summary.status());
        assertTrue(summary.message().contains("missing required column"));
    }

    @Test
    void returnsNullRatiosInsteadOfCrashingOnZeroBaseline() throws IOException {
        Path csv = writeCsv("zero.csv",
                HEADER,
                "10000,1000,naive,5,0.0,0.0,0.0,0.0,0,0.0,0.0,0.0,0.0,0,0,0,0",
                "10000,1000,optimized,5,0.0,0.0,0.0,0.0,0,0.0,0.0,0.0,0.0,0,0,0,0");

        BenchmarkComparisonResponse comparison =
                new BenchmarkService(csv.toString()).getSummary().comparisons().get(0);

        assertNull(comparison.speedupMultiplier());
        assertNull(comparison.speedupPercent());
        assertNull(comparison.throughputRatio());
        assertNull(comparison.latencyReductionPercent());
        assertNull(comparison.memoryRatio());
        assertEquals(0.0, comparison.memoryOverheadMb());
    }

    @Test
    void comparesTwoCsvSnapshotsAndRejectsPathTraversal() throws IOException {
        Path baseline = writeCsv("benchmark.backup.csv",
                HEADER,
                "10000,1000,naive,2,20.0,18.0,22.0,2000.0,500000,1500.0,3000.0,800.0,0.27,5956,2956,1500,1008",
                "10000,1000,optimized,2,10.0,9.0,11.0,1000.0,1000000,500.0,1000.0,300.0,0.41,5956,2956,1500,1008");
        Path current = writeCsv("benchmark.csv",
                HEADER,
                "10000,1000,naive,5,40.0,35.0,45.0,4000.0,250000,3000.0,7000.0,1500.0,0.27,5956,2956,1500,1008",
                "10000,1000,optimized,5,8.0,7.0,9.0,800.0,1250000,400.0,800.0,250.0,0.41,5956,2956,1500,1008");

        BenchmarkService service = new BenchmarkService(current.toString(), tempDir.toString());
        BenchmarkHistoryResponse history = service.compareSnapshots("benchmark.backup.csv", "benchmark.csv");

        assertTrue(history.available());
        assertEquals("OK", history.status());
        assertEquals(2, history.comparisons().size());
        assertEquals("REGRESSED", history.comparisons().get(0).trend()); // naive 20 -> 40ms (+100%)
        assertEquals("IMPROVED", history.comparisons().get(1).trend());  // optimized 10 -> 8ms (-20%)

        BenchmarkHistoryResponse unsafe = service.compareSnapshots("../secret.csv", "benchmark.csv");
        assertFalse(unsafe.available());
        assertEquals("INVALID", unsafe.status());
        assertNotNull(baseline);
    }

    private Path writeCsv(String fileName, String... lines) throws IOException {
        Path path = tempDir.resolve(fileName);
        Files.write(path, List.of(lines), StandardCharsets.UTF_8);
        return path;
    }
}
