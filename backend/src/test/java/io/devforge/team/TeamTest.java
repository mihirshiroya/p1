package io.devforge.team;

import java.util.Map;
import java.util.concurrent.Executors;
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

@SpringBootTest(properties={"forge.worker.enabled=false",
    "spring.datasource.url=jdbc:h2:mem:teamTests;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE"})
@AutoConfigureMockMvc
class TeamTest {
    @Autowired MockMvc api;
    @Autowired JdbcTemplate db;
    @Autowired Team team;
    @Autowired JsonMapper json;
    private String project;

    private MockHttpServletRequestBuilder send(String path, Object body) {
        return post(path).header("X-DevForge","dashboard").contentType("application/json").content(json.writeValueAsString(body));
    }

    private JsonNode ok(MockHttpServletRequestBuilder request) throws Exception {
        return json.readTree(api.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    @BeforeEach void createProject() throws Exception {
        String base = "/api/v1/projects";
        project = base + "/" + ok(send(base,Map.of("name","Board","brief","Private project brief","budgetCents",800))).get("id").asString();
    }

    private MockHttpServletRequestBuilder start(String key) {
        return send(project+"/runs",Map.of()).header("Idempotency-Key",key);
    }

    @Test void tokenShowsOnlyStatusAndIsHashedRevocableAndExpiring() throws Exception {
        ok(start("first"));
        var response = ok(send(project+"/tokens",Map.of("label","Status only","days",7)));
        var token = response.get("token").asString();
        var id = response.get("id").asString();
        var stored = db.queryForObject("select token_hash from project_tokens where id=?",String.class,id);
        assertNotEquals(token,stored);
        assertEquals(64,stored.length());
        String path = "/api/v1/token/project";
        api.perform(get(path)).andExpect(status().isUnauthorized());
        var status = ok(get(path).header("Authorization","Bearer "+token));
        assertEquals("Board",status.at("/project/name").asString());
        assertEquals(1,status.get("runs").size());
        assertFalse(status.toString().contains("Private project brief"));
        String metadata = ok(get(project+"/team")).toString();
        assertFalse(metadata.contains(token));
        assertFalse(metadata.contains(stored));
        String export = ok(get(project+"/export")).toString();
        assertFalse(export.contains(token));
        assertFalse(export.contains(stored));
        assertTrue(export.contains("Private project brief"));
        api.perform(delete(project+"/tokens/"+id).header("X-DevForge","dashboard")).andExpect(status().isOk());
        api.perform(get(path).header("Authorization","Bearer "+token)).andExpect(status().isUnauthorized());
        var second = ok(send(project+"/tokens",Map.of("label","Expired","days",1)));
        db.update("update project_tokens set expires_at=0 where id=?",second.get("id").asString());
        api.perform(get(path).header("Authorization","Bearer "+second.get("token").asString())).andExpect(status().isUnauthorized());
    }

    @Test void ownerOnlyAndInputValidation() throws Exception {
        var viewer = user("guest@example.org");
        api.perform(get(project+"/export").with(viewer)).andExpect(status().isNotFound());
        ok(send(project+"/members",Map.of("role","MAINTAINER","email","guest@example.org")));
        api.perform(get(project+"/export").with(viewer)).andExpect(status().isForbidden());
        api.perform(get(project+"/team").with(viewer)).andExpect(status().isForbidden());
        api.perform(send(project+"/tokens",Map.of("label","Unauthorized","days",1)).with(viewer))
            .andExpect(status().isForbidden());
        api.perform(send(project+"/team",Map.of("monthlyRuns",1,"timelineDays",1))).andExpect(status().isBadRequest());
        api.perform(send(project+"/tokens",Map.of("label","Bad expiry","days",0))).andExpect(status().isBadRequest());
    }

    @Test void concurrentStartsRespectQuotaAndPermitReplays() throws Exception {
        ok(send(project+"/team",Map.of("monthlyRuns",1,"timelineDays",0)));
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var a = pool.submit(() -> api.perform(start("a")).andReturn().getResponse().getStatus());
            var b = pool.submit(() -> api.perform(start("b")).andReturn().getResponse().getStatus());
            assertEquals(200,Math.min(a.get(),b.get()));
            assertEquals(429,Math.max(a.get(),b.get()));
            ok(start(a.get()==200 ? "a" : "b"));
        }
        assertEquals(1,ok(get(project+"/team")).get("runsThisMonth").asInt());
    }

    @Test void retentionOnlyExpiresOldTerminalTimelines() throws Exception {
        ok(send(project+"/team",Map.of("monthlyRuns",0,"timelineDays",7)));
        var id = ok(start("first")).get("id").asString();
        db.update("update runs set updated_at='2000-01-01T00:00:00Z' where id=?",id);
        team.expire();
        String sql = "select message from run_events where run_id=?";
        assertNotEquals("[expired]",db.queryForObject(sql,String.class,id));
        db.update("update runs set status='CANCELLED' where id=?",id);
        team.expire();
        assertEquals("[expired]",db.queryForObject(sql,String.class,id));
        assertTrue(ok(get(project+"/audit")).size()>0);
    }
}
