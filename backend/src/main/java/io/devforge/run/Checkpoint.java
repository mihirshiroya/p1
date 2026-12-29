package io.devforge.run;

import java.util.*;
import static org.springframework.http.HttpStatus.*;
import org.springframework.web.server.ResponseStatusException;

// Only RunStore writes the checkpoint, while holding a SELECT FOR UPDATE lock on this run.
// Immutable review documents are append-only. Approval is bound to both ID and content hash.
public final class Checkpoint {
    public record Story(String id, String title, List<String> criteria) {}
    public record Question(String id, String text) {}
    public record Spec(String id, int version, String hash, String createdAt, List<Story> stories, List<Question> questions) {}
    public record Task(String id, String title, String storyId, List<String> dependsOn) {}
    public record Design(String id, int version, String hash, String createdAt, String openapi, String schema, List<Task> tasks) {}
    public record Decision(String revisionId, boolean approved, String hash, String comment, String by, String at) {}
    public record Charge(String agent, long cents, String at, String model) {}

    public List<Spec> specs = new ArrayList<>();
    public List<Design> designs = new ArrayList<>();
    public Map<String,String> answers = new LinkedHashMap<>();
    public List<Decision> decisions = new ArrayList<>();
    public List<Charge> costs = new ArrayList<>();
    public Map<String,Object> evidence;
    public String template;
    public int repairs;
    public int modelRetries;
    public String resumeStatus;
    public Map<String,String> lockedTests = new LinkedHashMap<>();

    static void check(boolean valid, String message) {
        if (!valid) throw new ResponseStatusException(CONFLICT, message);
    }

    static boolean text(String value, int max) {
        return value != null && !value.isBlank() && value.length() <= max;
    }

    void approved() {
        check(!specs.isEmpty() && approved(specs.getLast().id(), specs.getLast().hash()), "Approve requirements first");
        check(!designs.isEmpty() && approved(designs.getLast().id(), designs.getLast().hash()), "Approve the plan first");
    }

    boolean approved(String id, String hash) {
        return decisions.stream().anyMatch(d -> d.revisionId.equals(id) && d.hash.equals(hash) && d.approved);
    }
}
