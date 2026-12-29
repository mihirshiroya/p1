package io.devforge.run;

import java.util.*;
import org.springframework.stereotype.Component;

/** A positive model recommendation can never grant deployment. Missing reports fail closed. */
@Component
final class Reviewer implements Activity {
    static final Set<String> REQUIRED=Set.of("build","unit","integration","browser","staticScan",
            "secrets","dependencies","signed","reports");
    public String name() { return "Reviewer"; }

    public Next execute(Job job) {
        var data=job.data();
        var proof=data.evidence;
        String reason=blocker(data);
        if (proof==null) return new Next(name(),"FAILED",reason);
        String commit=(String) proof.getOrDefault("commit","");
        String digest=(String) proof.getOrDefault("digest","");
        var links=new ArrayList<Map<String,String>>();
        for (var task:data.designs.getLast().tasks()) {
            var test=testFor(proof,task.storyId());
            links.add(Map.of("storyId",task.storyId(),"taskId",task.id(),"commit",commit,"digest",digest,"test",test));
        }
        proof.put("links",links);
        if (reason!=null) {
            proof.put("passed",false);
            proof.put("reason",reason);
            return new Next(name(),"FAILED","Release blocked. "+reason);
        }
        proof.put("reviewedCommit",commit);
        proof.put("reviewedDigest",digest);
        return new Next("DevOps","STAGING","Review passed for commit "+commit.substring(0,10)+". Smoke test pending.");
    }

    static String testFor(Map<String,Object> result,String storyId) {
        if (result.get("tests") instanceof List<?> tests) {
            for (var t:tests) {
                if (t instanceof Map<?,?> entry && storyId.equals(entry.get("storyId")) && entry.get("name") instanceof String name)
                    return name;
            }
        }
        return "";
    }

    static String blocker(Checkpoint data) {
        var e=data.evidence;
        if (e==null) return "No evidence was recorded.";
        if (!Boolean.TRUE.equals(e.get("passed"))) return e.get("reason") instanceof String reason && !reason.isBlank()
                ? reason : "The runner did not certify this build.";
        if (!(e.get("commit") instanceof String commit) || !commit.matches("[0-9a-f]{40}")) return "No tested commit.";
        if (!(e.get("digest") instanceof String digest) || !digest.matches("sha256:[0-9a-f]{64}")) return "Missing image digest.";
        if (!(e.get("checks") instanceof Map<?,?> checks)) return "Missing check reports.";
        for (var key:REQUIRED) {
            if (!Boolean.TRUE.equals(checks.get(key))) return "Failed or missing check — "+key+".";
        }
        if (!(e.get("findings") instanceof List<?> findings)) return "Missing review findings.";
        for (var item:findings) {
            if (!(item instanceof Map<?,?> finding) || !(finding.get("severity") instanceof String severity)
                || severity.equalsIgnoreCase("critical")) return "Open critical finding or incomplete review.";
        }
        if (!(e.get("tests") instanceof List<?> tests) || tests.isEmpty()) return "Missing test report.";
        for (var item:tests) {
            if (!(item instanceof Map<?,?> test) || !"PASSED".equals(test.get("status"))
                 || !commit.equals(test.get("commit"))) return "Test failure or commit mismatch.";
        }
        for (var story:data.specs.getLast().stories()) {
            if (testFor(e,story.id()).isBlank()) return "Missing evidence for "+story.id()+".";
        }
        return null;
    }
}
