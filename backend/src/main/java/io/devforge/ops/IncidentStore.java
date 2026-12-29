package io.devforge.ops;

import io.devforge.run.ModelGateway;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class IncidentStore {
    private final JdbcTemplate db;
    private final TransactionTemplate transactions;

    IncidentStore(JdbcTemplate db, TransactionTemplate transactions) {
        this.db = db;
        this.transactions = transactions;
    }

    // Normalize volatile record IDs and whitespace, but preserve HTTP status codes.
    static String fingerprint(String summary) {
        String canonical = summary.toLowerCase(Locale.ROOT)
            .replaceAll("\\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\\b", "#")
            .replaceAll("\\b(?![1-5][0-9]{2}\\b)[0-9]+\\b", "#")
            .replaceAll("\\s+", " ").strip();
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(canonical.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    void lock(String project) {
        db.queryForObject("select id from projects where id=? for update", String.class, project);
    }

    // Run after locking the project. A repeated delivery is not a second occurrence.
    String record(String project, String run, String key, Long event, String summary, String steps, String expected) {
        var duplicate = db.queryForList("select incident_id from incident_occurrences where run_id=? and request_key=?",
            String.class, run, key);
        if (!duplicate.isEmpty()) return duplicate.getFirst();
        var fingerprint = fingerprint(summary);
        var now = Instant.now().toString();
        var incident = db.queryForList("select id from incidents where project_id=? and fingerprint=?",
            String.class, project, fingerprint);
        String id;
        if (incident.isEmpty()) {
            id = UUID.randomUUID().toString();
            db.update("""
                insert into incidents(id, project_id, fingerprint, summary, steps, expected, hits, last_seen)
                values(?, ?, ?, ?, ?, ?, 1, ?)
                """, id, project, fingerprint, summary, steps, expected, now);
        } else {
            id = incident.getFirst();
            db.update("update incidents set hits=hits+1, last_seen=? where id=?", now, id);
            var first = db.queryForMap("select summary, steps, expected, hits from incidents where id=?", id);
            if ((int)first.get("hits") == 2) {
                String scenario = """
                    Scenario: %s
                      Given the application is running
                      When %s
                      Then %s
                    """.formatted(first.get("summary"), first.get("steps"), first.get("expected"));
                db.update("insert into maintenance_tickets(id, incident_id, scenario, created_at) values(?,?,?,?)",
                    UUID.randomUUID().toString(), id, scenario, now);
            }
        }
        db.update("""
            insert into incident_occurrences(incident_id, run_id, request_key, event_id, observed_at)
            values(?,?,?,?,?)
            """, id, run, key, event, now);
        return id;
    }

    // Replay missed staging failures after a restart. Each event is consumed once, even with multiple workers.
    @Scheduled(fixedDelay=5000)
    void collect() {
        record Failure(long event, String run, String project, String message) {}
        var failures = db.query("""
            select e.id, e.run_id, r.project_id, e.message from run_events e join runs r on r.id=e.run_id
            where e.agent='DevOps' and e.status='FAILED'
              and not exists (select 1 from incident_occurrences i where i.event_id=e.id)
            order by e.id limit 50
            """, (r,i) -> new Failure(r.getLong(1),r.getString(2),r.getString(3),r.getString(4)));
        for (var failure : failures) {
            transactions.executeWithoutResult(tx -> {
                lock(failure.project);
                record(failure.project, failure.run, "event:" + failure.event, failure.event,
                    ModelGateway.redact(failure.message).replaceAll("\\s+", " "),
                    "the approved image is staged", "the staging smoke test passes and the preview is available");
            });
        }
    }
}
