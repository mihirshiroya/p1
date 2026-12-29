package io.devforge.run;

import java.util.List;

// Agent calls execute outside database transactions. Implementations must use the stable
// key for external actions: a worker may disappear after a response but before commit.
interface Activity {
    class Failure extends RuntimeException { Failure(String safeMessage) { super(safeMessage); } }
    String name();
    record Job(String runId, String projectId, String name, String brief, String key, Checkpoint data) {}
    record Next(String agent, String status, String message, List<String> logs) {
        Next(String agent, String status, String message) { this(agent, status, message, List.of()); }
    }
    default long cost() { return 0; }
    default String model() { return "local"; }
    Next execute(Job job) throws Exception;
}
