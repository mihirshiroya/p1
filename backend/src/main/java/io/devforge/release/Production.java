package io.devforge.release;

import io.devforge.project.Access;
import io.devforge.run.Checkpoint;
import java.time.Instant;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;
import static org.springframework.http.HttpStatus.*;

/**
 * The gate rechecks the current reviewed image on every read and write. A previous
 * approval cannot be copied to a different run, digest, commit or project.
 * Production infrastructure is external. Only the owner can fetch a handover manifest.
 */
@RestController
@RequestMapping("/api/v1/images/{digest}")
public class Production {
    private final JdbcTemplate db;
    private final Access access;
    private final JsonMapper json;

    public Production(JdbcTemplate db,Access access,JsonMapper json) {
        this.db=db;
        this.access=access;
        this.json=json;
    }

    record Vote(String runId,String commit,Boolean approved,long expectedVersion) {}
    record Gate(String runId,String commit,String digest,long version,boolean approved,String by,String at) {}
    record Snapshot(String project,String status,String checkpoint) {}

    private void require(boolean valid,String message) {
        if (!valid) throw new ResponseStatusException(CONFLICT,message);
    }

    private Gate current(String runId,String digest,String... roles) {
        var run=db.query("select project_id,status,checkpoint from runs where id=? for update",
                (r,i)->new Snapshot(r.getString(1),r.getString(2),r.getString(3)),runId)
                .stream().findFirst().orElseThrow(()->new ResponseStatusException(NOT_FOUND,"Run not found"));
        var project=access.require(run.project,roles);
        require(!project.archived(),"Archived projects cannot release images");
        require("DELIVERED".equals(run.status),"Staging has not passed");
        var evidence=json.readValue(run.checkpoint,Checkpoint.class).evidence;
        require(evidence!=null && digest.matches("sha256:[0-9a-f]{64}")
                && digest.equals(evidence.get("digest")) && digest.equals(evidence.get("reviewedDigest")),
                "This image is not the reviewed image");
        String commit=Objects.toString(evidence.get("commit"),"");
        require(commit.matches("[0-9a-f]{40}") && commit.equals(evidence.get("reviewedCommit"))
                && Boolean.TRUE.equals(evidence.get("healthy")) && Boolean.TRUE.equals(evidence.get("passed"))
                && evidence.get("checks") instanceof Map<?,?> checks && Boolean.TRUE.equals(checks.get("signed")),
                "Release requires a signed, healthy and reviewed commit");
        return db.query("""
                select id,approved,actor,decided_at,commit_hash,image_digest
                from production_decisions where run_id=? order by id desc limit 1
                """,(r,i)->new Gate(runId,commit,digest,r.getLong(1),
                    r.getBoolean(2) && commit.equals(r.getString(5)) && digest.equals(r.getString(6)),
                    r.getString(3),r.getString(4)),runId)
                .stream().findFirst().orElse(new Gate(runId,commit,digest,0,false,"",""));
    }

    @GetMapping("/approval")
    @Transactional
    public Gate read(@PathVariable String digest,@RequestParam String runId) {
        return current(runId,digest);
    }

    @PostMapping("/approval")
    @Transactional
    public Gate decide(@PathVariable String digest,@RequestBody Vote vote) {
        var gate=current(vote.runId,digest,"OWNER","REVIEWER");
        require(gate.commit.equals(vote.commit) && vote.expectedVersion==gate.version,
            "The release has changed. Reload the decision before continuing.");
        require(vote.approved!=null && gate.approved!=vote.approved,"Choose a different release decision");
        db.update("""
            insert into production_decisions(run_id,image_digest,commit_hash,approved,actor,decided_at)
            values(?,?,?,?,?,?)
            """,vote.runId,digest,gate.commit,vote.approved,access.user(),Instant.now().toString());
        var project=db.queryForObject("select project_id from runs where id=?",String.class,vote.runId);
        access.audit(project,vote.approved?"PRODUCTION_APPROVED":"PRODUCTION_REVOKED",
                "Run "+vote.runId+" / "+gate.commit+" / "+digest);
        return current(vote.runId,digest);
    }

    @GetMapping("/production-manifest")
    @Transactional
    public ResponseEntity<Gate> manifest(@PathVariable String digest,@RequestParam String runId) {
        var gate=current(runId,digest,"OWNER");
        require(gate.approved,"The exact image and commit require production approval");
        access.audit(db.queryForObject("select project_id from runs where id=?",String.class,runId),
                "PRODUCTION_MANIFEST",digest);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=production-approval.json")
                .body(gate);
    }
}
