package io.devforge.team;

import io.devforge.project.Access;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import static org.springframework.http.HttpStatus.*;

@RestController
@RequestMapping("/api/v1")
public class Team {
    private final JdbcTemplate db;
    private final Access access;
    private final SecureRandom random = new SecureRandom();

    Team(JdbcTemplate db, Access access) {
        this.db = db;
        this.access = access;
    }

    record Limits(@NotNull @Min(0) @Max(100000) Integer monthlyRuns,
                  @NotNull @Min(0) @Max(3650) Integer timelineDays) {}
    record Issue(@NotBlank @Size(max=64) String label, @Min(1) @Max(365) int days) {}
    record Token(String id, String label, long createdAt, long expiresAt, Long revokedAt, Long lastUsedAt) {}
    record Policy(Limits limits, int runsThisMonth, List<Token> tokens) {}

    private static Limits limits(JdbcTemplate db,String id) {
        return db.query("select monthly_runs,timeline_days from project_limits where project_id=?",
            (rs,i)->new Limits(rs.getInt(1),rs.getInt(2)),id).stream().findFirst().orElse(new Limits(0,0));
    }

    private static int usage(JdbcTemplate db,String id) {
        String month = YearMonth.now(ZoneOffset.UTC).toString() + "-%";
        return db.queryForObject("select count(*) from runs where project_id=? and created_at like ?",Integer.class,id,month);
    }

    /** Called after checking for an idempotent replay, with the project row locked. */
    public static void enforceQuota(JdbcTemplate db, String projectId) {
        int cap = limits(db,projectId).monthlyRuns;
        if (cap > 0 && usage(db,projectId) >= cap)
            throw new ResponseStatusException(TOO_MANY_REQUESTS,"Project run quota reached for this UTC month");
    }

    private void ownerLock(String id) {
        access.require(id,"OWNER");
        db.queryForObject("select id from projects where id=? for update",String.class,id);
    }

    @GetMapping("/projects/{id}/team")
    Policy policy(@PathVariable String id) {
        access.require(id,"OWNER");
        var tokens = db.query("""
            select id, label, created_at, expires_at, revoked_at, last_used_at
            from project_tokens where project_id=? order by created_at desc
            """,(rs,i)-> new Token(rs.getString(1),rs.getString(2),rs.getLong(3),rs.getLong(4),
                rs.getObject(5,Long.class),rs.getObject(6,Long.class)),id);
        return new Policy(limits(db,id),usage(db,id),tokens);
    }

    @PostMapping("/projects/{id}/team")
    @Transactional
    public Limits update(@PathVariable String id,@RequestBody @Valid Limits input) {
        ownerLock(id);
        if (input.timelineDays > 0 && input.timelineDays < 7)
            throw new ResponseStatusException(BAD_REQUEST,"Timeline retention must be zero or at least seven days");
        db.update("delete from project_limits where project_id=?",id);
        db.update("insert into project_limits(project_id,monthly_runs,timeline_days) values(?,?,?)",
            id,input.monthlyRuns,input.timelineDays);
        access.audit(id,"LIMITS_CHANGED","Monthly runs "+input.monthlyRuns+", timeline days "+input.timelineDays);
        return input;
    }

    private static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    @PostMapping("/projects/{id}/tokens")
    @Transactional
    public ResponseEntity<Map<String,String>> issue(@PathVariable String id,@RequestBody @Valid Issue input) {
        ownerLock(id);
        long now = System.currentTimeMillis();
        int active = db.queryForObject("""
            select count(*) from project_tokens where project_id=? and revoked_at is null and expires_at>?
            """,Integer.class,id,now);
        if (active>=20) throw new ResponseStatusException(CONFLICT,"Revoke an existing token before creating another");
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        var secret = "dfp_" + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        var tokenId = UUID.randomUUID().toString();
        db.update("""
            insert into project_tokens(id,project_id,label,token_hash,created_at,expires_at)
            values(?,?,?,?,?,?)
            """,tokenId,id,input.label.strip(),hash(secret),now,now+Duration.ofDays(input.days).toMillis());
        access.audit(id,"STATUS_TOKEN_CREATED",tokenId);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("id",tokenId,"token",secret));
    }

    @DeleteMapping("/projects/{id}/tokens/{token}")
    @Transactional
    public void revoke(@PathVariable String id,@PathVariable String token) {
        ownerLock(id);
        int changed = db.update("update project_tokens set revoked_at=? where id=? and project_id=? and revoked_at is null",
            System.currentTimeMillis(),token,id);
        if (changed == 0) throw new ResponseStatusException(NOT_FOUND,"Token not found");
        access.audit(id,"STATUS_TOKEN_REVOKED",token);
    }

    // Bearer authentication is confined to this endpoint. It never creates a user session.
    @GetMapping("/token/project")
    @Transactional
    public ResponseEntity<Map<String,Object>> status(@RequestHeader(value="Authorization",required=false) String authorization) {
        if (authorization == null || !authorization.matches("Bearer dfp_[A-Za-z0-9_-]{43}"))
            throw new ResponseStatusException(UNAUTHORIZED,"A project status token is required");
        long now = System.currentTimeMillis();
        var token = hash(authorization.substring(7));
        String id = db.queryForList("""
            select project_id from project_tokens where token_hash=? and expires_at>? and revoked_at is null for update
            """,String.class,token,now).stream().findFirst().orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED,"Invalid or expired token"));
        db.update("update project_tokens set last_used_at=? where token_hash=?",now,token);
        var project = db.queryForMap("select id,name,archived from projects where id=?",id);
        var runs = db.queryForList("""
            select id,status,created_at,updated_at from runs where project_id=? order by created_at desc limit 30
            """,id);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("project",project,"runs",runs));
    }

    @GetMapping("/projects/{id}/export")
    @Transactional(isolation=Isolation.REPEATABLE_READ)
    public ResponseEntity<Map<String,Object>> export(@PathVariable String id) {
        var project = access.require(id,"OWNER");
        access.audit(id,"DATA_EXPORTED","Project records");
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("project",project);
        result.put("limits",limits(db,id));
        result.put("members",db.queryForList("select user_id,role from memberships where project_id=?",id));
        result.put("audit",db.queryForList("select * from audit_events where project_id=? order by id",id));
        result.put("runs",db.queryForList("""
            select id, name, brief, status, agent, checkpoint, spent_cents, created_at, updated_at
            from runs where project_id=? order by created_at
            """,id));
        result.put("events",db.queryForList("""
            select e.* from run_events e join runs r on e.run_id=r.id where r.project_id=? order by e.id
            """,id));
        result.put("releaseDecisions",db.queryForList("""
            select d.* from production_decisions d join runs r on d.run_id=r.id where r.project_id=? order by d.id
            """,id));
        result.put("incidents",db.queryForList("select * from incidents where project_id=?",id));
        result.put("tickets",db.queryForList("""
            select t.* from maintenance_tickets t join incidents i on t.incident_id=i.id where i.project_id=?
            """,id));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=devforge-"+project.id()+".json")
            .body(result);
    }

    // Keep the event cursor, approval evidence and audit records intact when timeline messages expire.
    @Scheduled(fixedDelay=3600000)
    void expire() {
        var now = Instant.now();
        record Window(String project, int days) {}
        var policies = db.query("select project_id,timeline_days from project_limits where timeline_days>0",
            (rs,i)->new Window(rs.getString(1),rs.getInt(2)));
        for (var item : policies) {
            db.update("""
                update run_events set message='[expired]' where message<>'[expired]' and run_id in (
                    select id from runs where project_id=? and status in ('FAILED','DELIVERED','CANCELLED') and updated_at<?)
                """,item.project,now.minus(Duration.ofDays(item.days)).toString());
        }
    }
}
