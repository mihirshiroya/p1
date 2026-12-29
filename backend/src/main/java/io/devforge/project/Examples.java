package io.devforge.project;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.ApplicationArguments;
import org.springframework.context.annotation.Profile;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Editable sample briefs for the local identity only. Never connect to a model on boot. */
@Component
@Profile("!oidc")
@ConditionalOnProperty(name="forge.examples",havingValue="true")
class Examples implements ApplicationRunner {
    private final JdbcTemplate db;
    Examples(JdbcTemplate db) { this.db=db; }
    @Override @Transactional
    public void run(ApplicationArguments args) {
        if (db.queryForObject("select count(*) from projects",Long.class)>0) return;
        sample(1,"TaskFlow","A Kanban board for teams to organize tasks, assign owners and track progress.",50);
        sample(2,"Spendwise","Track daily expenses, set monthly budgets and visualize spending by category.",40);
        sample(3,"Stockroom","An inventory dashboard with real-time stock levels and low-stock alerts.",75);
        sample(4,"Pulse","Monitor API uptime and latency with service health reports and incident alerts.",30);
        sample(5,"NoteSpace","A collaborative workspace for writing, organizing and sharing team notes.",60);
        sample(6,"Bookly","A scheduling app for managing availability, appointments and reminders.",25);
    }
    private void sample(int i,String name,String brief,int dollars) {
        String id = "example-"+i;
        String owner = "alex@devforge.local";
        db.update("insert into projects(id,name,brief,stack,owner,budget_cents,created_at) values(?,?,?,?,?,?,?)",
            id,name,brief,"Spring Boot · React · PostgreSQL",owner,dollars*100,Instant.now().minus(i,ChronoUnit.HOURS).toString());
        db.update("insert into memberships(project_id,user_id,role) values(?,?,'OWNER')",id,owner);
    }
}
