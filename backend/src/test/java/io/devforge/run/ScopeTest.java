package io.devforge.run;

import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.web.server.ResponseStatusException;
import static org.assertj.core.api.Assertions.*;
import static io.devforge.run.Checkpoint.*;

@SpringBootTest(properties={"forge.worker.enabled=false","forge.model.url=",
        "spring.datasource.url=jdbc:h2:mem:scopeTests;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE"})
@WithMockUser(username="alex@example.com")
class ScopeTest {
    @Autowired RunStore store;
    @Autowired JdbcTemplate db;
    @Autowired Product product;
    @Autowired ScopeController controller;
    String id;

    @BeforeEach void setup() {
        String project=RunStore.uid();
        db.update("""
            insert into projects(id,name,brief,stack,owner,budget_cents,created_at)
            values (?,'Board','Build something?','Spring','alex@example.com',100,?)
            """,project,RunStore.now());
        db.update("insert into memberships values (?, 'alex@example.com','OWNER')",project);
        id=store.start(project,"request");
    }

    @SuppressWarnings("unchecked")
    private Spec runProduct() {
        var claim=store.claim(id,Map.of("Product",product));
        store.finish(claim,product.execute(claim.job()));
        return ((List<Spec>)store.view(id).get("specs")).getLast();
    }

    @Test void answersRejectsEditsAndApprovesOnlyCurrentHash() {
        var draft=runProduct();
        assertThat(store.view(id)).containsEntry("status","WAITING_FOR_ANSWER");
        controller.answer(draft.questions().getFirst().id(),new ScopeController.Answer("Track deliveries"));
        var revised=runProduct();
        assertThat(revised.version()).isEqualTo(2);
        controller.decide(revised.id(),new ScopeController.Vote(false,revised.hash(),"Show shipping details"));
        var next=runProduct();
        assertThat(next.hash()).isNotEqualTo(revised.hash());
        var edit=new ScopeController.Edit(next.hash(),List.of(new Story("US-1","Track orders",List.of("Reload"))));
        controller.edit(next.id(),edit);
        assertThatThrownBy(()->controller.decide(next.id(),new ScopeController.Vote(true,next.hash(),"")))
                .isInstanceOf(ResponseStatusException.class);
        var edited=(Spec)((List<?>)store.view(id).get("specs")).getLast();
        assertThatThrownBy(()->controller.decide(edited.id(),new ScopeController.Vote(true,next.hash(),"")))
                .isInstanceOf(ResponseStatusException.class);
        var accepted=controller.decide(edited.id(),new ScopeController.Vote(true,edited.hash(),""));
        assertThat(accepted).containsEntry("agent","Architect").containsEntry("status","DRAFT");
        var vote=(Decision)((List<?>)accepted.get("decisions")).getLast();
        assertThat(vote.by()).isEqualTo("alex@example.com");
        assertThat(vote.hash()).isEqualTo(edited.hash());
    }
}
