package io.devforge.ops;

import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

@SpringBootTest(properties={"forge.worker.enabled=false","spring.datasource.url=jdbc:h2:mem:opsTests;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE"})
@AutoConfigureMockMvc
class OperationsTest {
    @Autowired MockMvc api;
    @Autowired JdbcTemplate db;
    @Autowired IncidentStore incidents;
    @Autowired JsonMapper json;
    String project, run;

    MockHttpServletRequestBuilder send(String path, Object body) {
        return post(path).header("X-DevForge","dashboard").contentType("application/json").content(json.writeValueAsString(body));
    }
    JsonNode ok(MockHttpServletRequestBuilder request) throws Exception {
        return json.readTree(api.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }
    @BeforeEach void createRun() throws Exception {
        String base = "/api/v1/projects";
        project = base + "/" + ok(send(base,Map.of("name","Board","brief","Build a task board","budgetCents",800))).get("id").asString();
        run = ok(send(project+"/runs",Map.of()).header("Idempotency-Key","start")).get("id").asString();
    }

    MockHttpServletRequestBuilder report(String summary, UUID key) {
        return send(project+"/incidents",Map.of("requestId",key,"runId",run,"summary",summary,
            "steps","I move the card","expected","the card stays moved"));
    }

    @Test void duplicateDeliveryThenConcurrentReportsCreateOneTicketAndOnePatch() throws Exception {
        var key = UUID.randomUUID();
        ok(report("Card 74 lost token=redactthis",key));
        ok(report("Card 74 lost token=redactthis",key));
        var first = ok(get(project+"/operations")).at("/incidents/0");
        assertEquals(1,first.get("hits").asInt());
        assertFalse(first.toString().contains("redactthis"));
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var a = pool.submit(() -> ok(report("Card 75 lost token=redactthis", UUID.randomUUID())));
            var b = pool.submit(() -> ok(report("CARD 76 lost token=redactthis", UUID.randomUUID())));
            assertEquals(a.get().get("id"),b.get().get("id"));
        }
        var issues = ok(get(project+"/operations")).get("incidents");
        assertEquals(1, issues.size());
        var issue = issues.get(0);
        assertEquals(3,issue.get("hits").asInt());
        assertTrue(issue.get("scenario").asString().contains("Then the card stays moved"));
        String path = project+"/tickets/"+issue.get("ticket").asString()+"/patch";
        var patch = ok(send(path,Map.of())).get("runId").asString();
        assertEquals(patch,ok(send(path,Map.of())).get("runId").asString());
        var data = ok(get("/api/v1/runs/"+patch));
        assertTrue(data.get("brief").asString().contains("When I move the card"));
        assertEquals("DRAFT",data.get("status").asString());
    }

    @Test void failedStagingIsCollectedOnceAndAlertsAreMemberSpecific() throws Exception {
        db.update("""
            insert into run_events(run_id,agent,status,message,occurred_at)
            values(?,'DevOps','FAILED','Smoke check failed','2026-12-29T00:00:00Z')
            """,run);
        incidents.collect();
        incidents.collect();
        var dashboard = ok(get(project+"/operations"));
        assertEquals(1,dashboard.at("/incidents/0/hits").asInt());
        assertEquals("FAILED",dashboard.at("/alerts/0/status").asString());
        ok(send(project+"/notifications",Map.of("approvals",true,"questions",true,"failures",false,
            "budget",true,"readThrough",dashboard.at("/alerts/0/id").asLong())));
        assertEquals(0,ok(get(project+"/operations")).get("alerts").size());
        var viewer = user("guest@example.org");
        api.perform(get(project+"/operations").with(viewer)).andExpect(status().isNotFound());
        ok(send(project+"/members",Map.of("role","VIEWER","email","guest@example.org")));
        assertEquals(1,ok(get(project+"/operations").with(viewer)).get("alerts").size());
        api.perform(report("Missing cards",UUID.randomUUID()).with(viewer)).andExpect(status().isForbidden());
    }
}
