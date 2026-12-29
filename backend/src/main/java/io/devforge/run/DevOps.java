package io.devforge.run;

import io.devforge.runner.Runner;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/runs/{id}")
final class DevOps implements Activity {
    private final Runner runner;
    private final RunStore store;
    DevOps(Runner runner,RunStore store) { this.runner=runner; this.store=store; }
    public String name() { return "DevOps"; }

    public Next execute(Job job) throws Exception {
        var data=job.data();
        var e=data.evidence;
        if (Reviewer.blocker(data)!=null || !Objects.equals(e.get("reviewedCommit"),e.get("commit"))
                || !Objects.equals(e.get("reviewedDigest"),e.get("digest")))
            throw new Failure("The reviewed commit or image has changed.");
        var commit=e.get("commit").toString();
        var digest=e.get("digest").toString();
        // The runner verifies the signature and swaps the healthy pointer atomically.
        var result=runner.stage(job.runId(),job.projectId(),commit,digest);
        var url="/api/v1/runs/"+job.runId()+"/staging";
        e.put("rollback",result.getOrDefault("rollback",""));
        if (!Boolean.TRUE.equals(result.get("healthy")) || !commit.equals(result.get("commit"))
                || !digest.equals(result.get("digest")) || !url.equals(result.get("url"))) {
            String reason="Staging health or identity check failed. The previous release remains unchanged.";
            e.put("reason",reason);
            return new Next(name(),"FAILED",reason);
        }
        e.put("healthy",true);
        e.put("url",url);
        return new Next(name(),"DELIVERED","Staging health verified. Source, setup guide and reports are ready.");
    }

    @GetMapping("/archive")
    ResponseEntity<byte[]> download(@PathVariable String id) throws Exception {
        if (store.view(id).get("evidence")==null)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No build output yet");
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("application/zip"))
                .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=devforge-"+id+".zip")
                .cacheControl(CacheControl.noStore()).body(runner.archive(id));
    }

    @GetMapping("/staging")
    ResponseEntity<String> preview(@PathVariable String id) throws Exception {
        if (!"DELIVERED".equals(store.view(id).get("status")))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No healthy staging deployment");
        return runner.preview(id);
    }
}
