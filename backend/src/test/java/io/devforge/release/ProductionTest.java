package io.devforge.release;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={"forge.worker.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:releaseTests;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE"})
@AutoConfigureMockMvc
class ProductionTest {
    @Autowired JdbcTemplate db;
    @Autowired MockMvc api;
    @Autowired JsonMapper json;
    String digest="sha256:"+"b".repeat(64), commit="a".repeat(40);
    String image="/api/v1/images/"+digest, decision=image+"/approval", manifest=image+"/production-manifest?runId=build";

    private String proof(String sha,String hash) {
        return json.writeValueAsString(Map.of("evidence",Map.of("commit",sha,"reviewedCommit",sha,
                "digest",hash,"reviewedDigest",hash,"healthy",true,"passed",true,"checks",Map.of("signed",true))));
    }

    private MockHttpServletRequestBuilder vote(boolean approved,long version) {
        return post(decision).contentType("application/json").header("X-DevForge","dashboard")
                .content(json.writeValueAsBytes(Map.of("runId","build","commit",commit,"approved",approved,"expectedVersion",version)));
    }

    @Test void imageHandoverRequiresCurrentDecisionForSameRunDigestAndCommit() throws Exception {
        db.update("""
            insert into projects(id,name,brief,stack,owner,budget_cents,created_at)
            values ('p','Board','Board','Spring','alex@devforge.local',100,'now')
            """);
        db.update("""
            insert into memberships values ('p','alex@devforge.local','OWNER'),
              ('p','reviewer','REVIEWER'), ('p','viewer','VIEWER')
            """);
        db.update("""
            insert into runs(id,project_id,request_key,name,brief,status,agent,checkpoint,created_at,updated_at)
            values ('build','p','key','Board','Board','STAGING','DevOps',?,'now','now')
            """,proof(commit,digest));
        api.perform(vote(true,0)).andExpect(status().isConflict());
        db.update("update runs set status='DELIVERED' where id='build'");
        api.perform(get(manifest)).andExpect(status().isConflict());
        api.perform(vote(true,0).with(user("viewer"))).andExpect(status().isForbidden());
        api.perform(vote(true,0).with(user("outsider"))).andExpect(status().isNotFound());
        var response=api.perform(vote(true,0).with(user("reviewer"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.approved").value(true)).andReturn().getResponse();
        long version=json.readTree(response.getContentAsString()).get("version").asLong();
        api.perform(get(manifest)).andExpect(status().isOk()).andExpect(jsonPath("$.digest").value(digest));
        api.perform(get(manifest).with(user("reviewer"))).andExpect(status().isForbidden());
        api.perform(vote(false,0)).andExpect(status().isConflict());
        db.update("update runs set checkpoint=? where id='build'",proof("c".repeat(40),digest));
        api.perform(get(manifest)).andExpect(status().isConflict());
        String other="sha256:"+"d".repeat(64);
        db.update("update runs set checkpoint=? where id='build'",proof(commit,other));
        api.perform(get(manifest)).andExpect(status().isConflict());
        api.perform(get(manifest.replace(digest,other))).andExpect(status().isConflict());
        db.update("update runs set checkpoint=? where id='build'",proof(commit,digest));
        api.perform(vote(false,version)).andExpect(status().isOk());
        api.perform(get(manifest)).andExpect(status().isConflict());
    }
}
