package io.devforge.ops;

import io.devforge.project.Access;
import io.devforge.run.ModelGateway;
import io.devforge.run.RunStore;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static org.springframework.http.HttpStatus.*;

@RestController
@RequestMapping("/api/v1/projects/{project}")
class Operations {
    private final Access access;
    private final IncidentStore incidents;
    private final RunStore runs;
    private final JdbcTemplate db;

    Operations(Access access, IncidentStore incidents, RunStore runs, JdbcTemplate db) {
        this.access = access;
        this.incidents = incidents;
        this.runs = runs;
        this.db = db;
    }

    record Preferences(boolean approvals, boolean questions, boolean failures, boolean budget, long readThrough) {}
    record Alert(long id, String runId, String status, String message, String at) {}
    record Incident(String id, String summary, String steps, String expected, int hits, String lastSeen,
                    String ticket, String scenario, String patch, String status) {}
    record Dashboard(Preferences preferences, List<Alert> alerts, List<Incident> incidents) {}
    record Report(String runId, UUID requestId, String summary, String steps, String expected) {}

    private Preferences preferences(String project) {
        return db.query("select * from notification_preferences where project_id=? and user_id=?", (r,i) ->
            new Preferences(r.getBoolean("approvals"),r.getBoolean("questions"),r.getBoolean("failures"),
                r.getBoolean("budget"),r.getLong("read_through")),project,access.user()).stream()
            .findFirst().orElse(new Preferences(true,true,true,true,0));
    }

    @GetMapping("/operations")
    Dashboard dashboard(@PathVariable String project) {
        access.require(project);
        var pref = preferences(project);
        var alerts = db.query("""
            select e.id, e.run_id, e.status, e.message, e.occurred_at
            from run_events e join runs r on r.id=e.run_id
            where r.project_id=? and (
                (? and e.status in ('SPEC_REVIEW','DESIGN_REVIEW'))
                or (? and e.status='WAITING_FOR_ANSWER')
                or (? and e.status='FAILED')
                or (? and (e.status='BUDGET_STOPPED' or e.message like 'Budget warning%')))
            order by e.id desc limit 50
            """, (r,i) -> new Alert(r.getLong(1), r.getString(2), r.getString(3), r.getString(4), r.getString(5)),
            project,pref.approvals,pref.questions,pref.failures,pref.budget);
        var issues = db.query("""
            select i.*, t.id ticket, t.scenario, t.patch_run_id, r.status
            from incidents i left join maintenance_tickets t on t.incident_id=i.id
            left join runs r on r.id=t.patch_run_id where i.project_id=? order by i.last_seen desc
            """, (r,j) -> new Incident(r.getString("id"),r.getString("summary"),r.getString("steps"),r.getString("expected"),
                r.getInt("hits"),r.getString("last_seen"),r.getString("ticket"),r.getString("scenario"),
                r.getString("patch_run_id"),r.getString("status")),project);
        return new Dashboard(pref,alerts,issues);
    }

    @PostMapping("/notifications")
    @Transactional
    public Preferences save(@PathVariable String project,@RequestBody Preferences pref) {
        access.require(project);
        incidents.lock(project);
        var current = preferences(project);
        if (pref.readThrough > current.readThrough && db.queryForObject("""
            select count(*) from run_events e join runs r on r.id=e.run_id where e.id=? and r.project_id=?
            """,Integer.class,pref.readThrough,project) == 0) throw new ResponseStatusException(BAD_REQUEST,"Unknown event");
        db.update("delete from notification_preferences where project_id=? and user_id=?",project,access.user());
        db.update("""
            insert into notification_preferences(project_id,user_id,approvals,questions,failures,budget,read_through)
            values(?,?,?,?,?,?,?)
            """, project,access.user(),pref.approvals,pref.questions,pref.failures,pref.budget,
            Math.max(current.readThrough,pref.readThrough));
        access.audit(project,"NOTIFICATIONS_UPDATED","In-app");
        return preferences(project);
    }

    private String clean(String value, int limit) {
        if (value == null || value.isBlank() || value.length() > limit)
            throw new ResponseStatusException(BAD_REQUEST, "Provide a summary, steps and expected behavior");
        return ModelGateway.redact(value).replaceAll("\\s+", " ").strip();
    }

    @PostMapping("/incidents")
    @Transactional
    public Map<String,String> report(@PathVariable String project, @RequestBody Report report) {
        access.require(project,"OWNER","MAINTAINER");
        incidents.lock(project);
        if (report.requestId == null) throw new ResponseStatusException(BAD_REQUEST,"Missing report ID");
        if (db.queryForObject("select count(*) from runs where project_id=? and id=?",Integer.class,project,report.runId) == 0)
            throw new ResponseStatusException(NOT_FOUND,"Run not found");
        var id = incidents.record(project,report.runId,"report:"+report.requestId,null,
            clean(report.summary,180),clean(report.steps,600),clean(report.expected,600));
        access.audit(project,"INCIDENT_REPORTED",id);
        return Map.of("id",id);
    }

    @PostMapping("/tickets/{ticket}/patch")
    @Transactional
    public Map<String,String> patch(@PathVariable String project, @PathVariable String ticket) {
        access.require(project,"OWNER","MAINTAINER");
        incidents.lock(project);
        var scenario = db.queryForList("""
            select t.scenario from maintenance_tickets t join incidents i on i.id=t.incident_id
            where i.project_id=? and t.id=?
            """,String.class,project,ticket).stream().findFirst().orElseThrow(() ->
                new ResponseStatusException(NOT_FOUND,"Ticket not found"));
        String run = runs.startPatch(project,"patch:"+ticket,
            "Maintenance ticket "+ticket+". Include the following regression scenario in the acceptance criteria:\n"+scenario);
        if (db.update("update maintenance_tickets set patch_run_id=? where id=? and patch_run_id is null",run,ticket) > 0)
            access.audit(project,"PATCH_REQUESTED",ticket+" / "+run);
        return Map.of("runId",run);
    }
}
