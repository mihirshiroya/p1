package io.devforge.run;

import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.web.server.ResponseStatusException;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest(properties={"forge.worker.enabled=false","spring.datasource.url=jdbc:h2:mem:storeTests;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE"})
@WithMockUser(username="maker@example.com")
class RunStoreTest {
    @Autowired RunStore store;
    @Autowired JdbcTemplate db;
    String project;

    private final Map<String,Activity> agents = Map.of("Product",new Activity() {
        public String name() { return "Product"; }
        public long cost() { return 50; }
        public Next execute(Job job) { return new Next(name(),"SPEC_REVIEW","Ready"); }
    });

    @BeforeEach void setup() {
        project=RunStore.uid();
        db.update("""
            insert into projects(id,name,brief,stack,owner,budget_cents,created_at)
            values (?,'Board','Create a task board','Spring','maker@example.com',100,?)
            """,project,RunStore.now());
        db.update("insert into memberships values (?, 'maker@example.com','OWNER')",project);
    }

    @Test void idempotencyPauseResumeAndReplay() {
        var id=store.start(project,"request");
        assertThat(store.start(project,"request")).isEqualTo(id);
        var claim=store.claim(id,agents);
        assertThat(store.claim(id,agents)).isNull();
        store.control(id,"pause");
        store.finish(claim,new Activity.Next("Product","SPEC_REVIEW","Ready"));
        assertThat(store.view(id)).containsEntry("status","PAUSED").containsEntry("spentCents",50L);
        long last=store.events(id,0).getLast().id();
        store.control(id,"resume");
        assertThat(store.events(id,last)).extracting(RunStore.Event::status).containsExactly("SPEC_REVIEW");
        store.control(id,"cancel");
        assertThatThrownBy(()->store.control(id,"resume")).isInstanceOf(ResponseStatusException.class);
    }

    @Test void expiredWorkerCannotOverwriteNewCheckpoint() {
        var id=store.start(project,"request");
        var dead=store.claim(id,agents);
        db.update("update runs set claimed_until=1 where id=?",id);
        var live=store.claim(id,agents);
        store.progress(dead,"Obsolete");
        store.progress(live,"Live progress");
        assertThat(store.events(id,0)).extracting(RunStore.Event::message).contains("Live progress");
        store.finish(dead,new Activity.Next("Product","FAILED","Obsolete"));
        store.finish(live,new Activity.Next("Product","SPEC_REVIEW","Ready"));
        assertThat(store.view(id)).containsEntry("status","SPEC_REVIEW");
        assertThat(store.events(id,0)).extracting(RunStore.Event::message).doesNotContain("Obsolete");
    }

    @Test void competingReservationsNeverExceedProjectCap() throws Exception {
        List<String> ids=new ArrayList<>();
        for (int i=0;i<8;i++) ids.add(store.start(project,"key"+i));
        try (var pool=Executors.newVirtualThreadPerTaskExecutor()) {
            var tickets=ids.stream().map(id->pool.submit(()->store.claim(id,agents))).toList();
            int granted=0;
            for (var ticket:tickets) if (ticket.get()!=null) granted++;
            assertThat(granted).isEqualTo(2);
        }
        assertThat(db.queryForObject("select sum(spent_cents) from runs where project_id=?",Long.class,project)).isEqualTo(100L);
        assertThat(ids.stream().map(id->store.view(id).get("status")).filter("BUDGET_STOPPED"::equals).count()).isEqualTo(6);
    }
}
