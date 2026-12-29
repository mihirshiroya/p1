package io.devforge.run;

import io.devforge.project.Access;
import java.time.Instant;
import java.sql.ResultSet;
import java.sql.SQLException;
import org.springframework.transaction.annotation.Isolation;
import java.util.*;
import java.util.function.BiFunction;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;
import static org.springframework.http.HttpStatus.*;
import static io.devforge.run.Checkpoint.*;

@Service
public class RunStore {
    private final JdbcTemplate db;
    private final Access access;
    private final JsonMapper json;
    record Row(String id, String project, String name, String brief, String agent, String status, Checkpoint data,
               int generation, String token, long lease, long spent, String createdAt, String updatedAt) {}
    record Event(long id, String agent, String status, String message, String at) {}
    record Claim(Row row, Activity.Job job, String token) {}
    private static final Set<String> TERMINAL = Set.of("DELIVERED","FAILED","CANCELLED");
    private static final long LEASE_MS = 60000;
    static String uid() { return UUID.randomUUID().toString(); }
    static String now() { return Instant.now().toString(); }

    RunStore(JdbcTemplate db, Access access, JsonMapper json) {
        this.db = db;
        this.access = access;
        this.json = json;
    }

    private ResponseStatusException missing() { return new ResponseStatusException(NOT_FOUND, "Run not found"); }

    private Row readRow(ResultSet r) throws SQLException {
        return new Row(r.getString("id"),r.getString("project_id"),r.getString("name"),r.getString("brief"),
            r.getString("agent"),r.getString("status"),json.readValue(r.getString("checkpoint"),Checkpoint.class),
            r.getInt("generation"),r.getString("claim_token"),r.getLong("claimed_until"),r.getLong("spent_cents"),
            r.getString("created_at"),r.getString("updated_at"));
    }

    private Row get(String id, boolean lock) {
        return db.query("select * from runs where id=?" + (lock ? " for update" : ""),
            (r,i) -> readRow(r),id).stream().findFirst().orElseThrow(this::missing);
    }

    private long lockProject(String project) {
        return db.queryForObject("select budget_cents from projects where id=? for update", Long.class, project);
    }

    private long spent(String project) {
        return db.queryForObject("select coalesce(sum(spent_cents),0) from runs where project_id=?", Long.class, project);
    }

    @Transactional
    public String start(String projectId, String key) {
        return startPatch(projectId,key,"");
    }

    @Transactional
    public String startPatch(String projectId,String key,String context) {
        if (!text(key,150)) throw new ResponseStatusException(BAD_REQUEST, "Supply an Idempotency-Key up to 150 characters");
        access.require(projectId, "OWNER", "MAINTAINER");
        lockProject(projectId);
        var project = access.require(projectId, "OWNER", "MAINTAINER");
        var existing = db.queryForList("select id from runs where project_id=? and request_key=?",String.class,projectId,key);
        if (!existing.isEmpty()) return existing.getFirst();
        io.devforge.team.Team.enforceQuota(db,projectId);
        check(!project.archived(), "Project archived");
        check(project.budgetCents()>0, "Set a project budget before starting a run");
        String id = uid(), at = now();
        db.update("""
            insert into runs(id,project_id,request_key,name,brief,status,agent,checkpoint,created_at,updated_at)
            values (?,?,?,?,?,'DRAFT','Product','{}',?,?)
            """,id,projectId,key,project.name(),project.brief()+(context.isBlank() ? "" : "\n\n"+context),at,at);
        event(id,"Product","DRAFT","Run created. Preparing requirements.");
        access.audit(projectId,"RUN_STARTED",id);
        return id;
    }

    private void event(String id,String agent,String status,String message) {
        db.update("insert into run_events(run_id,agent,status,message,occurred_at) values (?,?,?,?,?)",
                id,agent,status,message,now());
    }

    List<Event> events(String id,long after) {
        return db.query("select * from run_events where run_id=? and id>? order by id",(r,i) ->
            new Event(r.getLong("id"),r.getString("agent"),r.getString("status"),r.getString("message"),r.getString("occurred_at")),id,after);
    }

    boolean member(String run,String user) {
        return db.queryForObject("""
            select count(*) from memberships m join runs r on m.project_id=r.project_id where r.id=? and m.user_id=?
            """,Integer.class,run,user)>0;
    }

    // One consistent snapshot, two role-filtered reads regardless of run count.
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public List<Map<String,Object>> list() {
        String user = access.user();
        var byRun = new HashMap<String,List<Event>>();
        db.query("""
            select e.* from run_events e join runs r on r.id=e.run_id
            join memberships m on m.project_id=r.project_id where m.user_id=? order by e.id
            """, (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
                var item = new Event(rs.getLong("id"),rs.getString("agent"),rs.getString("status"),
                    rs.getString("message"),rs.getString("occurred_at"));
                byRun.computeIfAbsent(rs.getString("run_id"),unused->new ArrayList<>()).add(item);
            },user);
        return db.query("""
            select r.*,m.role,p.budget_cents,sum(r.spent_cents) over(partition by r.project_id) as project_total
            from runs r join projects p on p.id=r.project_id join memberships m on m.project_id=r.project_id
            where m.user_id=? order by r.updated_at desc,r.id
            """,(rs,i) -> render(readRow(rs),rs.getString("role"),rs.getLong("budget_cents"),
                rs.getLong("project_total"),byRun.getOrDefault(rs.getString("id"),List.of())),user);
    }

    Map<String,Object> view(String id) {
        Row r = get(id,false);
        var p = access.require(r.project);
        return render(r,p.role(),p.budgetCents(),spent(r.project),events(id,0));
    }

    private Map<String,Object> render(Row r,String role,long budget,long total,List<Event> history) {
        var result = new LinkedHashMap<String,Object>();
        result.put("id",r.id); result.put("name",r.name); result.put("projectId",r.project);
        result.put("role",role); result.put("brief",r.brief); result.put("status",r.status); result.put("agent",r.agent);
        result.put("createdAt",r.createdAt); result.put("updatedAt",r.updatedAt); result.put("spentCents",r.spent);
        result.put("budgetCents",budget); result.put("projectSpentCents",total);
        result.put("events",history); result.put("costs",r.data.costs); result.put("specs",r.data.specs);
        result.put("answers",r.data.answers); result.put("designs",r.data.designs);
        result.put("decisions",r.data.decisions); result.put("evidence",r.data.evidence);
        return result;
    }

    private void save(Row r, Checkpoint data, String agent, String status, String message, boolean advance) {
        db.update("""
            update runs set checkpoint=?, agent=?, status=?, updated_at=?, generation=?, claimed_until=? where id=?
            """,json.writeValueAsString(data),agent,status,now(),r.generation+(advance ? 1:0),advance ? 0L : r.lease,r.id);
        event(r.id,agent,status,message);
    }

    @Transactional
    public void control(String id,String command) {
        Row r = get(id,true);
        access.require(r.project,"OWNER","MAINTAINER");
        check(!TERMINAL.contains(r.status),"This run is finished");
        check(!(r.agent.equals("DevOps") && r.lease!=0),"Staging is committing a release");
        String next;
        switch(command) {
            case "pause" -> {
                check(!Set.of("PAUSED","BUDGET_STOPPED").contains(r.status),"Already stopped");
                next = "PAUSED";
                r.data.resumeStatus = r.status;
            }
            case "resume" -> {
                check(Set.of("PAUSED","BUDGET_STOPPED").contains(r.status),"Run is not paused");
                next = r.data.resumeStatus;
                r.data.resumeStatus = null;
            }
            case "cancel" -> next = "CANCELLED";
            default -> throw missing();
        }
        save(r,r.data,r.agent,next,"Run " + (command.equals("resume")?"resumed":next.toLowerCase(Locale.ROOT))+".",command.equals("cancel"));
        access.audit(r.project,"RUN_"+command.toUpperCase(Locale.ROOT),r.id);
    }

    void index(String revision,String runId) {
        db.update("insert into revision_index(id,run_id) values (?,?)",revision,runId);
    }

    @Transactional
    public String revise(String id, String action, BiFunction<Row,String,Activity.Next> revision, String... roles) {
        var run = db.queryForList("select run_id from revision_index where id=?",String.class,id).stream().findFirst().orElseThrow(this::missing);
        var r = get(run,true);
        access.require(r.project,roles);
        var next = revision.apply(r,access.user());
        save(r,r.data,next.agent(),next.status(),next.message(),true);
        access.audit(r.project,action,r.id+" / "+id);
        return r.id;
    }

    private static final String QUEUED = "status in ('DRAFT','BUILDING','VERIFYING','REVIEWING','STAGING')";
    List<String> due() {
        return db.queryForList("select id from runs where "+QUEUED+" and claimed_until<? order by updated_at limit 20",
                String.class,System.currentTimeMillis());
    }

    @Transactional
    public Claim claim(String id,Map<String,Activity> agents) {
        Row r = get(id,true);
        long nowMillis = System.currentTimeMillis();
        if (r.lease >= nowMillis || !Set.of("DRAFT","BUILDING","VERIFYING","REVIEWING","STAGING").contains(r.status)) return null;
        var agent = agents.get(r.agent);
        if (agent == null) {
            save(r,r.data,r.agent,"FAILED",r.agent+" activity is unavailable.",true);
            return null;
        }
        long limit = lockProject(r.project);
        long cents = agent.cost();
        // Serialize all project reservations with budget changes. A crashed provider call is
        // charged conservatively; every retry needs a new reservation before it may execute.
        if (cents<0 || cents>limit-spent(r.project)) {
            r.data.resumeStatus=r.status;
            save(r,r.data,r.agent,"BUDGET_STOPPED","Project spending limit reached. Raise the budget to resume.",true);
            return null;
        }
        if (!r.agent.equals("Product") && !r.agent.equals("Architect")) r.data.approved();
        if (r.agent.equals("Architect")) check(!r.data.specs.isEmpty() &&
                r.data.approved(r.data.specs.getLast().id(),r.data.specs.getLast().hash()),"Approve requirements first");
        r.data.costs.add(new Charge(r.agent,cents,now(),agent.model()));
        String token = uid();
        db.update("update runs set claim_token=?,claimed_until=?,spent_cents=spent_cents+?,checkpoint=?,updated_at=? where id=?",
                token,nowMillis+LEASE_MS,cents,json.writeValueAsString(r.data),now(),r.id);
        event(r.id,r.agent,r.status,r.agent+" started · "+agent.model());
        if (cents>0 && limit-spent(r.project)<=limit/5) event(r.id,r.agent,r.status,"Budget warning · 20% or less remaining.");
        return new Claim(r,new Activity.Job(r.id,r.project,r.name,r.brief,r.id+":"+r.generation,r.data),token);
    }

    @Transactional
    public void progress(Claim claim, String message) {
        Row current = get(claim.row.id,true);
        if (current.generation==claim.row.generation && claim.token.equals(current.token))
            event(current.id,current.agent,current.status,message);
    }

    void renew(Claim claim) {
        db.update("update runs set claimed_until=? where id=? and generation=? and claim_token=?",
                System.currentTimeMillis()+LEASE_MS,claim.row.id,claim.row.generation,claim.token);
    }

    @Transactional
    public void finish(Claim claim, Activity.Next next) {
        Row r = get(claim.row.id,true);
        if (r.generation!=claim.row.generation || !claim.token.equals(r.token)) return;
        var data = claim.job.data();
        if (r.data.specs.size()<data.specs.size()) {
            index(data.specs.getLast().id(),r.id);
            for (var q : data.specs.getLast().questions()) index(q.id(),r.id);
        }
        if (r.data.designs.size()<data.designs.size()) index(data.designs.getLast().id(),r.id);
        for (String log: next.logs()) event(r.id,r.agent,r.status,log);
        boolean pause = r.status.equals("PAUSED") && !TERMINAL.contains(next.status());
        data.resumeStatus = pause ? next.status():null;
        save(r,data,next.agent(),pause?"PAUSED":next.status(),next.message(),true);
    }
}
