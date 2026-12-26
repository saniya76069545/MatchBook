package com.matchbook.api.service;

import com.matchbook.api.dto.BenchmarkComparisonResponse;
import com.matchbook.api.dto.BenchmarkEngineMetricsResponse;
import com.matchbook.api.dto.BenchmarkHistoryResponse;
import com.matchbook.api.dto.BenchmarkSummaryResponse;
import com.matchbook.benchmark.BenchmarkSize;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Reads actual benchmark results from CSV and builds paired Naive vs. Optimized comparisons.
 *
 * <p>This service never hardcodes performance values and re-reads the CSV file on each request
 * so newly completed benchmark runs appear without restarting the API.
 */
@Service
public class BenchmarkService {

    static final String MEMORY_METRIC_NOTE =
            "CSV column peak_memory_mb represents retained heap memory after System.gc() "
                    + "at the end of the benchmark stream (excluding pre-created Order objects).";

    static final String CORRECTNESS_NOTE =
            "CSV-level verification checks that both engines produced identical trades, "
                    + "partial fills, cancellations, and max active orders. Full event outcome, "
                    + "trade log, and final order book equality is enforced during benchmark "
                    + "execution by EngineOutput.requireSameAs.";

    private static final List<String> REQUIRED_COLUMNS = List.of(
            "events",
            "active_scale",
            "engine",
            "runs",
            "avg_total_ms",
            "min_total_ms",
            "max_total_ms",
            "avg_latency_ns",
            "throughput_events_per_sec",
            "avg_insertion_ns",
            "avg_matching_ns",
            "avg_cancellation_ns",
            "peak_memory_mb",
            "trades",
            "partial_fills",
            "cancellations",
            "max_active_orders"
    );

    private static final List<Integer> CONFIGURED_SIZES =
            BenchmarkSize.ALL.stream().map(BenchmarkSize::events).toList();

    private final Path csvPath;
    private final Path resultsDir;

    public BenchmarkService(String csvPath) {
        this.csvPath = Path.of(csvPath);
        Path parent = this.csvPath.toAbsolutePath().getParent();
        this.resultsDir = parent != null ? parent : Path.of("benchmark-results");
    }

    @Autowired
    public BenchmarkService(
            @Value("${matchbook.benchmark.csv-path:benchmark-results/benchmark.csv}") String csvPath,
            @Value("${matchbook.benchmark.results-dir:benchmark-results}") String resultsDir) {
        this.csvPath = Path.of(csvPath);
        this.resultsDir = Path.of(resultsDir);
    }

    /** Returns the full benchmark summary, paired comparisons, and status metadata. */
    public BenchmarkSummaryResponse getSummary() {
        LoadResult load = loadRows();
        if (!load.readable()) {
            return new BenchmarkSummaryResponse(
                    false,
                    load.status(),
                    load.message(),
                    csvPath.toString(),
                    load.lastUpdated(),
                    MEMORY_METRIC_NOTE,
                    CORRECTNESS_NOTE,
                    false,
                    CONFIGURED_SIZES,
                    List.of(),
                    CONFIGURED_SIZES,
                    load.warnings(),
                    List.of()
            );
        }

        if (load.rows().isEmpty()) {
            String status = load.warnings().isEmpty() ? "EMPTY" : "ERROR";
            String message = load.warnings().isEmpty()
                    ? "Benchmark CSV exists but contains no data rows."
                    : "Benchmark CSV contains no valid data rows.";
            return new BenchmarkSummaryResponse(
                    false,
                    status,
                    message,
                    csvPath.toString(),
                    load.lastUpdated(),
                    MEMORY_METRIC_NOTE,
                    CORRECTNESS_NOTE,
                    false,
                    CONFIGURED_SIZES,
                    List.of(),
                    CONFIGURED_SIZES,
                    load.warnings(),
                    List.of()
            );
        }

        List<BenchmarkComparisonResponse> comparisons = buildComparisons(load.rows(), load.warnings());
        List<Integer> completedSizes = comparisons.stream()
                .filter(BenchmarkComparisonResponse::complete)
                .map(BenchmarkComparisonResponse::events)
                .distinct()
                .sorted()
                .toList();
        List<Integer> missingSizes = CONFIGURED_SIZES.stream()
                .filter(size -> !completedSizes.contains(size))
                .toList();

        boolean allVerified = !comparisons.isEmpty()
                && comparisons.stream().allMatch(BenchmarkComparisonResponse::correctnessVerified);
        boolean hasIncomplete = comparisons.stream().anyMatch(c -> !c.complete());
        boolean hasWarnings = !load.warnings().isEmpty();

        String status;
        String message;
        if (hasWarnings || hasIncomplete) {
            status = "PARTIAL";
            message = "Loaded benchmark results with incomplete entries or parse warnings.";
        } else if (!allVerified) {
            status = "MISMATCH";
            message = "Loaded benchmark results, but at least one configuration has mismatched counts.";
        } else {
            status = "OK";
            message = "Loaded " + comparisons.size() + " verified benchmark comparison(s) from CSV.";
        }

        return new BenchmarkSummaryResponse(
                true,
                status,
                message,
                csvPath.toString(),
                load.lastUpdated(),
                MEMORY_METRIC_NOTE,
                CORRECTNESS_NOTE,
                allVerified,
                CONFIGURED_SIZES,
                completedSizes,
                missingSizes,
                List.copyOf(load.warnings()),
                comparisons
        );
    }

    /** Returns the raw parsed engine rows from the CSV file (sorted by event count, then engine). */
    public List<BenchmarkEngineMetricsResponse> getRawResults() {
        LoadResult load = loadRows();
        if (!load.readable() || load.rows().isEmpty()) {
            return List.of();
        }
        return load.rows().stream()
                .sorted(Comparator.comparingInt(BenchmarkEngineMetricsResponse::events)
                        .thenComparing(BenchmarkEngineMetricsResponse::engine))
                .toList();
    }

    /** Returns the paired comparison for a single event count, if present in the CSV. */
    public Optional<BenchmarkComparisonResponse> getComparisonByEvents(int events) {
        return getSummary().comparisons().stream()
                .filter(comparison -> comparison.events() == events)
                .findFirst();
    }

    /** Compares two saved CSV snapshots inside the configured benchmark-results directory. */
    public BenchmarkHistoryResponse compareSnapshots(String requestedBaseline, String requestedCurrent) {
        List<String> snapshots = listSnapshotFiles();
        if (snapshots.isEmpty()) {
            return new BenchmarkHistoryResponse(
                    false,
                    "MISSING",
                    "No benchmark CSV snapshots found in " + resultsDir + ".",
                    null,
                    null,
                    List.of(),
                    List.of()
            );
        }

        String currentName = (requestedCurrent == null || requestedCurrent.isBlank())
                ? (snapshots.contains("benchmark.csv") ? "benchmark.csv" : snapshots.get(0))
                : requestedCurrent.trim();

        String baselineName;
        if (requestedBaseline != null && !requestedBaseline.isBlank()) {
            baselineName = requestedBaseline.trim();
        } else if (snapshots.contains("benchmark.backup.csv")) {
            baselineName = "benchmark.backup.csv";
        } else {
            baselineName = snapshots.stream()
                    .filter(name -> !name.equals(currentName))
                    .findFirst()
                    .orElse(currentName);
        }

        if (!isSafeSnapshotName(baselineName) || !isSafeSnapshotName(currentName)) {
            return new BenchmarkHistoryResponse(
                    false,
                    "INVALID",
                    "Snapshot names must be plain CSV filenames inside " + resultsDir + ".",
                    baselineName,
                    currentName,
                    snapshots,
                    List.of()
            );
        }

        Path baselinePath = resultsDir.resolve(baselineName);
        Path currentPath = resultsDir.resolve(currentName);
        if (!Files.exists(baselinePath) || !Files.exists(currentPath)) {
            return new BenchmarkHistoryResponse(
                    false,
                    "MISSING",
                    "Requested snapshot file(s) not found.",
                    baselineName,
                    currentName,
                    snapshots,
                    List.of()
            );
        }

        LoadResult baselineLoad = loadRowsFrom(baselinePath);
        LoadResult currentLoad = loadRowsFrom(currentPath);
        if (!baselineLoad.readable() || !currentLoad.readable()) {
            return new BenchmarkHistoryResponse(
                    false,
                    "ERROR",
                    "Could not parse one or both benchmark snapshot files.",
                    baselineName,
                    currentName,
                    snapshots,
                    List.of()
            );
        }

        Map<RowKey, BenchmarkEngineMetricsResponse> baselineMap = new HashMap<>();
        for (BenchmarkEngineMetricsResponse row : baselineLoad.rows()) {
            baselineMap.put(new RowKey(row.events(), row.activeScale(), row.engine()), row);
        }

        Map<RowKey, BenchmarkEngineMetricsResponse> currentMap = new HashMap<>();
        for (BenchmarkEngineMetricsResponse row : currentLoad.rows()) {
            currentMap.put(new RowKey(row.events(), row.activeScale(), row.engine()), row);
        }

        List<RowKey> commonKeys = new ArrayList<>();
        for (RowKey key : currentMap.keySet()) {
            if (baselineMap.containsKey(key)) {
                commonKeys.add(key);
            }
        }
        commonKeys.sort(Comparator.comparingInt(RowKey::events)
                .thenComparingInt(RowKey::activeScale)
                .thenComparing(RowKey::engine));

        List<BenchmarkHistoryResponse.BenchmarkDeltaEntry> deltas = new ArrayList<>();
        for (RowKey key : commonKeys) {
            BenchmarkEngineMetricsResponse b = baselineMap.get(key);
            BenchmarkEngineMetricsResponse c = currentMap.get(key);
            Double totalChangePct = safeChangePercent(b.avgTotalMs(), c.avgTotalMs());
            Double tpsChangePct = safeChangePercent(b.throughputEventsPerSec(), c.throughputEventsPerSec());
            Double latencyChangePct = safeChangePercent(b.avgLatencyNs(), c.avgLatencyNs());
            Double memChangeMb = round(c.peakMemoryMb() - b.peakMemoryMb(), 2);

            String trend;
            if (totalChangePct == null) {
                trend = "UNKNOWN";
            } else if (totalChangePct < -5.0) {
                trend = "IMPROVED";
            } else if (totalChangePct > 5.0) {
                trend = "REGRESSED";
            } else {
                trend = "STABLE";
            }

            deltas.add(new BenchmarkHistoryResponse.BenchmarkDeltaEntry(
                    key.events(),
                    key.activeScale(),
                    key.engine(),
                    b.runs(),
                    c.runs(),
                    b.avgTotalMs(),
                    c.avgTotalMs(),
                    totalChangePct,
                    b.throughputEventsPerSec(),
                    c.throughputEventsPerSec(),
                    tpsChangePct,
                    b.avgLatencyNs(),
                    c.avgLatencyNs(),
                    latencyChangePct,
                    b.peakMemoryMb(),
                    c.peakMemoryMb(),
                    memChangeMb,
                    trend
            ));
        }

        String status = deltas.isEmpty() ? "NO_OVERLAP" : "OK";
        String message = deltas.isEmpty()
                ? "No matching (events, active_scale, engine) rows found between selected snapshots."
                : "Compared " + deltas.size() + " matching engine configuration(s).";

        return new BenchmarkHistoryResponse(
                true,
                status,
                message,
                baselineName,
                currentName,
                snapshots,
                deltas
        );
    }

    private List<String> listSnapshotFiles() {
        if (!Files.isDirectory(resultsDir)) {
            return List.of();
        }
        try (Stream<Path> stream = Files.list(resultsDir)) {
            return stream
                    .filter(Files::isRegularFile)
                    .map(path -> path.getFileName().toString())
                    .filter(name -> name.toLowerCase(Locale.ROOT).endsWith(".csv"))
                    .sorted()
                    .toList();
        } catch (IOException ex) {
            return List.of();
        }
    }

    private static boolean isSafeSnapshotName(String name) {
        return name != null
                && !name.isBlank()
                && !name.contains("..")
                && !name.contains("/")
                && !name.contains("\\")
                && name.toLowerCase(Locale.ROOT).endsWith(".csv");
    }

    private List<BenchmarkComparisonResponse> buildComparisons(
            List<BenchmarkEngineMetricsResponse> rows,
            List<String> warnings) {

        Map<SizeKey, Map<String, BenchmarkEngineMetricsResponse>> grouped = new TreeMap<>();
        for (BenchmarkEngineMetricsResponse row : rows) {
            SizeKey key = new SizeKey(row.events(), row.activeScale());
            Map<String, BenchmarkEngineMetricsResponse> byEngine =
                    grouped.computeIfAbsent(key, ignored -> new LinkedHashMap<>());
            String engineKey = row.engine().toLowerCase(Locale.ROOT);
            if (byEngine.containsKey(engineKey)) {
                warnings.add("Duplicate entry for events=" + row.events()
                        + ", active_scale=" + row.activeScale()
                        + ", engine=" + engineKey + "; keeping the latest row.");
            }
            byEngine.put(engineKey, row);
        }

        List<BenchmarkComparisonResponse> comparisons = new ArrayList<>();
        for (Map.Entry<SizeKey, Map<String, BenchmarkEngineMetricsResponse>> entry : grouped.entrySet()) {
            SizeKey key = entry.getKey();
            Map<String, BenchmarkEngineMetricsResponse> byEngine = entry.getValue();
            BenchmarkEngineMetricsResponse naive = byEngine.get("naive");
            BenchmarkEngineMetricsResponse optimized = byEngine.get("optimized");

            List<String> missingEngines = new ArrayList<>();
            if (naive == null) {
                missingEngines.add("naive");
            }
            if (optimized == null) {
                missingEngines.add("optimized");
            }
            boolean complete = missingEngines.isEmpty();

            Double speedupMultiplier = null;
            Double speedupPercent = null;
            Double throughputRatio = null;
            Double latencyReductionPercent = null;
            Double memoryOverheadMb = null;
            Double memoryRatio = null;

            boolean correctnessVerified = false;
            String correctnessStatus;
            String correctnessDetails;

            if (!complete) {
                correctnessStatus = "INCOMPLETE";
                correctnessDetails = "Missing engine result(s): " + String.join(", ", missingEngines) + ".";
            } else {
                speedupMultiplier = safeRatio(naive.avgTotalMs(), optimized.avgTotalMs());
                speedupPercent = safeReductionPercent(naive.avgTotalMs(), optimized.avgTotalMs());
                throughputRatio = safeRatio(
                        optimized.throughputEventsPerSec(), naive.throughputEventsPerSec());
                latencyReductionPercent = safeReductionPercent(
                        naive.avgLatencyNs(), optimized.avgLatencyNs());
                memoryOverheadMb = round(optimized.peakMemoryMb() - naive.peakMemoryMb(), 2);
                memoryRatio = safeRatio(optimized.peakMemoryMb(), naive.peakMemoryMb());

                List<String> mismatches = findCountMismatches(naive, optimized);
                if (mismatches.isEmpty()) {
                    correctnessVerified = true;
                    correctnessStatus = "VERIFIED";
                    correctnessDetails =
                            "Both engines matched on trades, partial fills, cancellations, "
                                    + "and max active orders.";
                } else {
                    correctnessVerified = false;
                    correctnessStatus = "MISMATCH";
                    correctnessDetails = "Engine outputs disagree on: " + String.join(", ", mismatches) + ".";
                }
            }

            comparisons.add(new BenchmarkComparisonResponse(
                    key.events(),
                    key.activeScale(),
                    complete,
                    List.copyOf(missingEngines),
                    naive,
                    optimized,
                    speedupMultiplier,
                    speedupPercent,
                    throughputRatio,
                    latencyReductionPercent,
                    memoryOverheadMb,
                    memoryRatio,
                    correctnessVerified,
                    correctnessStatus,
                    correctnessDetails
            ));
        }

        return comparisons;
    }

    private List<String> findCountMismatches(
            BenchmarkEngineMetricsResponse naive,
            BenchmarkEngineMetricsResponse optimized) {
        List<String> mismatches = new ArrayList<>();
        if (naive.trades() != optimized.trades()) {
            mismatches.add("trades (" + naive.trades() + " vs " + optimized.trades() + ")");
        }
        if (naive.partialFills() != optimized.partialFills()) {
            mismatches.add("partial_fills (" + naive.partialFills()
                    + " vs " + optimized.partialFills() + ")");
        }
        if (naive.cancellations() != optimized.cancellations()) {
            mismatches.add("cancellations (" + naive.cancellations()
                    + " vs " + optimized.cancellations() + ")");
        }
        if (naive.maxActiveOrders() != optimized.maxActiveOrders()) {
            mismatches.add("max_active_orders (" + naive.maxActiveOrders()
                    + " vs " + optimized.maxActiveOrders() + ")");
        }
        return mismatches;
    }

    private LoadResult loadRows() {
        return loadRowsFrom(csvPath);
    }

    private LoadResult loadRowsFrom(Path targetPath) {
        List<String> warnings = new ArrayList<>();
        if (!Files.exists(targetPath)) {
            return new LoadResult(
                    false,
                    "MISSING",
                    "Benchmark CSV file not found at " + targetPath + ". Run BenchmarkMain to generate it.",
                    null,
                    List.of(),
                    warnings
            );
        }

        String lastUpdated = readLastUpdated(targetPath);
        List<String> lines;
        try {
            lines = Files.readAllLines(targetPath, StandardCharsets.UTF_8);
        } catch (IOException ex) {
            return new LoadResult(
                    false,
                    "ERROR",
                    "Failed to read benchmark CSV: " + ex.getMessage(),
                    lastUpdated,
                    List.of(),
                    warnings
            );
        }

        int headerIndex = -1;
        for (int i = 0; i < lines.size(); i++) {
            if (!lines.get(i).trim().isEmpty()) {
                headerIndex = i;
                break;
            }
        }
        if (headerIndex < 0) {
            return new LoadResult(
                    false,
                    "EMPTY",
                    "Benchmark CSV file is empty.",
                    lastUpdated,
                    List.of(),
                    warnings
            );
        }

        String headerLine = stripBom(lines.get(headerIndex));
        String[] headerParts = headerLine.split(",", -1);
        Map<String, Integer> columnIndex = new HashMap<>();
        for (int i = 0; i < headerParts.length; i++) {
            columnIndex.put(headerParts[i].trim().toLowerCase(Locale.ROOT), i);
        }

        List<String> missingColumns = REQUIRED_COLUMNS.stream()
                .filter(column -> !columnIndex.containsKey(column))
                .toList();
        if (!missingColumns.isEmpty()) {
            return new LoadResult(
                    false,
                    "ERROR",
                    "Benchmark CSV header is missing required column(s): "
                            + String.join(", ", missingColumns),
                    lastUpdated,
                    List.of(),
                    warnings
            );
        }

        List<BenchmarkEngineMetricsResponse> rows = new ArrayList<>();
        for (int i = headerIndex + 1; i < lines.size(); i++) {
            String rawLine = lines.get(i).trim();
            if (rawLine.isEmpty()) {
                continue;
            }
            String[] values = rawLine.split(",", -1);
            if (values.length < headerParts.length) {
                warnings.add("Line " + (i + 1) + " skipped: expected "
                        + headerParts.length + " columns but found " + values.length + ".");
                continue;
            }
            try {
                rows.add(parseRow(values, columnIndex));
            } catch (IllegalArgumentException ex) {
                warnings.add("Line " + (i + 1) + " skipped: " + ex.getMessage());
            }
        }

        return new LoadResult(true, "OK", null, lastUpdated, rows, warnings);
    }

    private BenchmarkEngineMetricsResponse parseRow(String[] values, Map<String, Integer> cols) {
        String engine = cell(values, cols, "engine").toLowerCase(Locale.ROOT);
        if (engine.isEmpty()) {
            throw new IllegalArgumentException("engine column is empty.");
        }
        int events = parsePositiveInt(values, cols, "events");
        int activeScale = parsePositiveInt(values, cols, "active_scale");
        int runs = parsePositiveInt(values, cols, "runs");

        return new BenchmarkEngineMetricsResponse(
                events,
                activeScale,
                engine,
                runs,
                parseNonNegativeDouble(values, cols, "avg_total_ms"),
                parseNonNegativeDouble(values, cols, "min_total_ms"),
                parseNonNegativeDouble(values, cols, "max_total_ms"),
                parseNonNegativeDouble(values, cols, "avg_latency_ns"),
                parseNonNegativeDouble(values, cols, "throughput_events_per_sec"),
                parseNonNegativeDouble(values, cols, "avg_insertion_ns"),
                parseNonNegativeDouble(values, cols, "avg_matching_ns"),
                parseNonNegativeDouble(values, cols, "avg_cancellation_ns"),
                parseNonNegativeDouble(values, cols, "peak_memory_mb"),
                parseNonNegativeInt(values, cols, "trades"),
                parseNonNegativeInt(values, cols, "partial_fills"),
                parseNonNegativeInt(values, cols, "cancellations"),
                parseNonNegativeInt(values, cols, "max_active_orders")
        );
    }

    private static String cell(String[] values, Map<String, Integer> cols, String name) {
        return values[cols.get(name)].trim();
    }

    private static int parsePositiveInt(String[] values, Map<String, Integer> cols, String name) {
        int value = parseNonNegativeInt(values, cols, name);
        if (value <= 0) {
            throw new IllegalArgumentException(name + " must be positive, got " + value + ".");
        }
        return value;
    }

    private static int parseNonNegativeInt(String[] values, Map<String, Integer> cols, String name) {
        String text = cell(values, cols, name);
        try {
            int value = Integer.parseInt(text);
            if (value < 0) {
                throw new IllegalArgumentException(name + " must be non-negative, got " + value + ".");
            }
            return value;
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("invalid integer for " + name + ": '" + text + "'.");
        }
    }

    private static double parseNonNegativeDouble(
            String[] values, Map<String, Integer> cols, String name) {
        String text = cell(values, cols, name);
        try {
            double value = Double.parseDouble(text);
            if (!Double.isFinite(value) || value < 0.0) {
                throw new IllegalArgumentException(
                        name + " must be a finite non-negative number, got " + value + ".");
            }
            return value;
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("invalid number for " + name + ": '" + text + "'.");
        }
    }

    private static String stripBom(String line) {
        return line.startsWith("\uFEFF") ? line.substring(1) : line;
    }

    private static Double safeRatio(double numerator, double denominator) {
        if (!Double.isFinite(numerator) || !Double.isFinite(denominator) || denominator <= 0.0) {
            return null;
        }
        return round(numerator / denominator, 2);
    }

    private static Double safeReductionPercent(double baseline, double candidate) {
        if (!Double.isFinite(baseline) || !Double.isFinite(candidate) || baseline <= 0.0) {
            return null;
        }
        return round((baseline - candidate) / baseline * 100.0, 2);
    }

    private static Double safeChangePercent(double baseline, double current) {
        if (!Double.isFinite(baseline) || !Double.isFinite(current) || baseline <= 0.0) {
            return null;
        }
        return round((current - baseline) / baseline * 100.0, 2);
    }

    private static double round(double value, int scale) {
        return BigDecimal.valueOf(value).setScale(scale, RoundingMode.HALF_UP).doubleValue();
    }

    private String readLastUpdated(Path targetPath) {
        try {
            return Files.getLastModifiedTime(targetPath).toInstant().toString();
        } catch (IOException ex) {
            return null;
        }
    }

    private record RowKey(int events, int activeScale, String engine) {
    }

    private record SizeKey(int events, int activeScale) implements Comparable<SizeKey> {
        private static final Comparator<SizeKey> COMPARATOR =
                Comparator.comparingInt(SizeKey::events).thenComparingInt(SizeKey::activeScale);

        @Override
        public int compareTo(SizeKey other) {
            return COMPARATOR.compare(this, other);
        }
    }

    private record LoadResult(
            boolean readable,
            String status,
            String message,
            String lastUpdated,
            List<BenchmarkEngineMetricsResponse> rows,
            List<String> warnings
    ) {
    }
}
