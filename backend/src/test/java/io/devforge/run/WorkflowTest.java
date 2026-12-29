package io.devforge.run;

import io.devforge.runner.Runner;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.env.Environment;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static io.devforge.run.ReviewerTest.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** All activities, HTTP and persistence are real. Only disposable sandbox execution is substituted. */
@SpringBootTest(properties={"forge.worker.enabled=false","forge.model.url=",
        "spring.datasource.url=jdbc:h2:mem:workflow;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE"})
@AutoConfigureMockMvc
class WorkflowTest {
    @Autowired MockMvc api;
    @Autowired RunStore store;
    @Autowired List<Activity> activities;
    @Autowired Environment environment;
    @Autowired JsonMapper json;
    @MockitoBean Runner runner;

    private JsonNode perform(MockHttpServletRequestBuilder request) throws Exception {
        return json.readTree(api.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    private MockHttpServletRequestBuilder write(String path,Object body) {
        return post(path).contentType("application/json").header("X-DevForge","dashboard").content(json.writeValueAsBytes(body));
    }

    private MockHttpServletRequestBuilder vote(String type,JsonNode revision) {
        var path="/api/v1/"+type+"-revisions/"+revision.get("id").asString()+"/decision";
        return write(path,Map.of("approved",true,"hash",revision.get("hash").asString()));
    }

    @Test void accessReviewsBuildAndDelivery() throws Exception {
        var worker=new RunWorker(store,activities,environment);
        var project=perform(write("/api/v1/projects",Map.of("name","Demo","brief","A task board","budgetCents",100)));
        var p="/api/v1/projects/"+project.get("id").asString();
        String viewer="viewer@example.com";
        api.perform(write(p+"/members",Map.of("email",viewer,"role","VIEWER"))).andExpect(status().isOk());
        var run=perform(write(p+"/runs",Map.of()).header("Idempotency-Key","request"));
        var id=run.get("id").asString();
        var path="/api/v1/runs/"+id;
        api.perform(get("/api/v1/runs").with(user("stranger"))).andExpect(status().isOk())
            .andExpect(jsonPath("$").isEmpty());
        api.perform(get(path).with(user("stranger"))).andExpect(status().isNotFound());
        api.perform(get(path+"/events").with(user("stranger"))).andExpect(status().isNotFound());
        api.perform(write(path+"/pause",Map.of()).with(user(viewer))).andExpect(status().isForbidden());
        assertThat(worker.advance(id)).isTrue();
        assertThat(worker.advance(id)).isFalse();
        var spec=perform(get(path)).at("/specs/0");
        api.perform(vote("spec",spec).with(user(viewer))).andExpect(status().isForbidden());
        perform(vote("spec",spec));
        assertThat(worker.advance(id)).isTrue();
        assertThat(worker.advance(id)).isFalse();
        verifyNoInteractions(runner);
        var design=perform(get(path)).at("/designs/0");
        perform(vote("design",design));

        var report=ReviewerTest.build().data().evidence;
        report.put("tests",List.of("US-1","US-2","US-3").stream()
                .map(s->Map.of("storyId",s,"name","Test "+s,"status","PASSED","commit",COMMIT)).toList());
        when(runner.execute(eq(id),anyString(),anyString(),anyString(),anyList(),eq(0),anyMap())).thenReturn(report);
        when(runner.stage(eq(id),anyString(),eq(COMMIT),eq(DIGEST)))
                .thenReturn(Map.of("url",path+"/staging","healthy",true,"commit",COMMIT,"digest",DIGEST));
        for (int i=0;i<5;i++) assertThat(worker.advance(id)).isTrue();
        assertThat(worker.advance(id)).isFalse();
        verify(runner,times(1)).stage(eq(id),anyString(),eq(COMMIT),eq(DIGEST));
        var finished=perform(get(path).with(user(viewer)));
        var list=perform(get("/api/v1/runs").with(user(viewer)));
        assertThat(list.get(0)).isEqualTo(finished);
        assertThat(finished.get("status").asString()).isEqualTo("DELIVERED");
        assertThat(finished.get("spentCents").asInt()).isEqualTo(10);
        assertThat(finished.at("/evidence/links").size()).isEqualTo(design.get("tasks").size());
        assertThat(finished.at("/evidence/url").asString()).isEqualTo(path+"/staging");
    }
}
