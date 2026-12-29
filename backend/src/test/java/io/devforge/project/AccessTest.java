package io.devforge.project;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
class AccessTest {
    @Autowired MockMvc api;
    @Test void membersAndIsolation() throws Exception {
        String path = "/api/v1/projects";
        String data = "{\"name\":\"Travel\",\"brief\":\"Map my trips\",\"budgetCents\":1500}";
        api.perform(post(path).contentType("application/json").content(data)).andExpect(status().isForbidden());
        api.perform(post(path).header("X-DevForge","dashboard").contentType("application/json").content(data.replace("1500","0")))
            .andExpect(status().isBadRequest());
        var body = api.perform(post(path).header("X-DevForge","dashboard").contentType("application/json").content(data))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String project=path+"/"+new JsonMapper().readTree(body).get("id").asString();
        var other = user("other@example.org");
        api.perform(get(project).with(other)).andExpect(status().isNotFound());
        api.perform(post(project+"/members").header("X-DevForge","dashboard").contentType("application/json")
                .content("{\"email\":\"other@example.org\",\"role\":\"VIEWER\"}")).andExpect(status().isOk());
        api.perform(get(project).with(other)).andExpect(status().isOk());
        api.perform(put(project).with(other).header("X-DevForge","dashboard").contentType("application/json").content(data))
            .andExpect(status().isForbidden());
        api.perform(get(project+"/audit")).andExpect(jsonPath("$[0].action").value("MEMBER_ADDED"));
    }
}
