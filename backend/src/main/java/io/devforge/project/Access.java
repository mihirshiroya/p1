package io.devforge.project;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.*;
import static org.springframework.http.HttpStatus.*;

@Service
public class Access {
    private final JdbcTemplate db;
    public Access(JdbcTemplate db) { this.db = db; }

    public String user() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null) throw new ResponseStatusException(UNAUTHORIZED);
        if (authentication.getPrincipal() instanceof OidcUser oidc) {
            if (!Boolean.TRUE.equals(oidc.getEmailVerified()) || oidc.getEmail() == null)
                throw new ResponseStatusException(FORBIDDEN, "Verified email required");
            return oidc.getEmail().toLowerCase(Locale.ROOT);
        }
        return authentication.getName();
    }

    List<Project> projects(String id) {
        return db.query("""
            select p.*,m.role from projects p join memberships m on p.id=m.project_id
            where m.user_id=?
            """ + (id==null ? " order by p.created_at desc" : " and p.id=?"), (r,i) ->
                new Project(r.getString("id"),r.getString("name"),r.getString("brief"),r.getString("stack"),
                    r.getString("owner"),r.getLong("budget_cents"),r.getBoolean("archived"),
                    r.getString("created_at"),r.getString("role")),id==null ? new Object[]{user()} : new Object[]{user(),id});
    }

    public Project require(String id, String... roles) {
        var p = projects(id).stream().findFirst().orElseThrow(() -> new ResponseStatusException(NOT_FOUND,"Project not found"));
        if (roles.length>0 && !Arrays.asList(roles).contains(p.role()))
            throw new ResponseStatusException(FORBIDDEN,"Your role cannot perform this action");
        return p;
    }

    public void audit(String projectId,String action,String detail) {
        db.update("insert into audit_events(project_id,actor,action,detail,at_time) values(?,?,?,?,?)",
            projectId,user(),action,detail,Instant.now().toString());
    }
}
