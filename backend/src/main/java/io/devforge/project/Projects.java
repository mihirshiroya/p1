package io.devforge.project;

import java.util.*;
import java.time.Instant;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.core.env.Environment;
import static org.springframework.http.HttpStatus.*;

@RestController
@RequestMapping("/api/v1")
public class Projects {
    private final Access access;
    private final JdbcTemplate db;
    private final Environment env;
    public Projects(Access access, JdbcTemplate db, Environment env) {
        this.access=access; this.db=db; this.env=env;
    }

    public record Input(@NotBlank @Size(max=80) String name, @NotBlank @Size(max=12000) String brief,
                 @Min(1) @Max(100000000) long budgetCents, Boolean archived) { public Input { if (archived==null) archived=false; } }
    record Member(@NotBlank @Email @Size(max=255) String email,
                  @NotBlank @Pattern(regexp="VIEWER|MAINTAINER|REVIEWER") String role) {}

    @GetMapping("/me") Map<String,Object> me() {
        return Map.of("email",access.user(),"local",!env.matchesProfiles("oidc"),
                "offline",env.getProperty("forge.model.url","").isBlank(),
                "model",env.getProperty("FORGE_MODEL_NAME","Local templates"));
    }
    @GetMapping("/projects") List<Project> list() { return access.projects(null); }
    @GetMapping("/projects/{id}") Project get(@PathVariable String id) { return access.require(id); }

    @PostMapping("/projects") @Transactional
    public Project create(@Valid @RequestBody Input input) {
        String id = UUID.randomUUID().toString();
        db.update("insert into projects(id,name,brief,stack,owner,budget_cents,created_at) values(?,?,?,?,?,?,?)",
            id,input.name().strip(),input.brief().strip(),"Spring Boot · React · PostgreSQL",access.user(),input.budgetCents(),Instant.now().toString());
        db.update("insert into memberships(project_id,user_id,role) values(?,?,'OWNER')",id,access.user());
        access.audit(id,"PROJECT_CREATED",input.name());
        return get(id);
    }

    @PutMapping("/projects/{id}") @Transactional
    public Project update(@PathVariable String id,@Valid @RequestBody Input input) {
        access.require(id,"OWNER","MAINTAINER");
        db.queryForObject("select id from projects where id=? for update",String.class,id);
        var p = get(id);
        if (!p.role().equals("OWNER") && (p.budgetCents()!=input.budgetCents() || p.archived()!=input.archived() || !p.name().equals(input.name())))
            throw new ResponseStatusException(FORBIDDEN,"Only owners can change the project name, budget or archive state");
        if (input.budgetCents() < p.budgetCents() && spent(id)>input.budgetCents())
            throw new ResponseStatusException(CONFLICT,"Limit cannot be lower than spending to date");
        db.update("update projects set name=?,brief=?,budget_cents=?,archived=? where id=?",
            input.name().strip(),input.brief().strip(),input.budgetCents(),input.archived(),id);
        access.audit(id,"PROJECT_UPDATED","Budget in cents: "+input.budgetCents()+", archived: "+input.archived());
        return get(id);
    }

    private long spent(String id) {
        return db.queryForObject("select coalesce(sum(spent_cents),0) from runs where project_id=?", Long.class,id);
    }

    @GetMapping("/projects/{id}/members")
    List<Member> members(@PathVariable String id) {
        get(id);
        return db.query("select user_id,role from memberships where project_id=? order by user_id",
                (rs,i)->new Member(rs.getString(1),rs.getString(2)),id);
    }

    @PostMapping("/projects/{id}/members") @Transactional
    public void add(@PathVariable String id,@RequestBody @Valid Member member) {
        access.require(id,"OWNER");
        String email=member.email().toLowerCase(Locale.ROOT);
        remove(id,email);
        db.update("insert into memberships(project_id,user_id,role) values(?,?,?)",id,email,member.role());
        access.audit(id,"MEMBER_ADDED",email+" "+member.role());
    }

    @DeleteMapping("/projects/{id}/members") @Transactional
    public void remove(@PathVariable String id,@RequestParam String email) {
        if (access.require(id,"OWNER").owner().equals(email)) throw new ResponseStatusException(CONFLICT,"Cannot remove owner");
        if (db.update("delete from memberships where project_id=? and user_id=? and role<>'OWNER'",id,email)>0)
            access.audit(id,"MEMBER_REMOVED",email);
    }

    record Audit(String action, String actor, String detail, String at) {}
    @GetMapping("/projects/{id}/audit")
    List<Audit> audit(@PathVariable String id) {
        access.require(id,"OWNER");
        return db.query("select * from audit_events where project_id=? order by id desc limit 200",
                (rs,i)->new Audit(rs.getString("action"),rs.getString("actor"),rs.getString("detail"),rs.getString("at_time")),id);
    }
}
