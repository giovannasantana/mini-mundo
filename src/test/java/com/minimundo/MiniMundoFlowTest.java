package com.minimundo;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:flow;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
class MiniMundoFlowTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    private String email;
    private String token;

    @BeforeEach
    void registerAndLogin() throws Exception {
        email = "user-" + UUID.randomUUID() + "@example.com";
        token = registerAndLogin(email);
    }

    @Test
    void rejectsProtectedRoutesWithoutToken() throws Exception {
        mockMvc.perform(get("/api/projects")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/tasks")).andExpect(status().isUnauthorized());
    }

    @Test
    void rejectsDuplicateEmailAndWrongPassword() throws Exception {
        anonymous(post("/auth/register"), Map.of("name", "Another User", "email", email, "password", "secret1"))
                .andExpect(status().isConflict());
        anonymous(post("/auth/login"), Map.of("email", email, "password", "wrong-password"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("E-mail ou senha incorretos."));
    }

    @Test
    void validatesRegistration() throws Exception {
        anonymous(post("/auth/register"), Map.of("name", "ab", "email", "invalid", "password", "123"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.name").exists())
                .andExpect(jsonPath("$.fieldErrors.email").exists())
                .andExpect(jsonPath("$.fieldErrors.password").exists());
    }

    @Test
    void logoutInvalidatesToken() throws Exception {
        mockMvc.perform(get("/api/projects").header("Authorization", "Bearer " + token)).andExpect(status().isOk());
        mockMvc.perform(post("/auth/logout").header("Authorization", "Bearer " + token)).andExpect(status().isNoContent());
        mockMvc.perform(get("/api/projects").header("Authorization", "Bearer " + token)).andExpect(status().isUnauthorized());
    }

    @Test
    void managesProjectsAndTasks() throws Exception {
        long projectId = createProject("Apollo");

        authorized(post("/api/projects"), projectBody("apollo")).andExpect(status().isConflict());

        authorized(get("/api/projects").param("search", "apo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)));

        long firstTask = createTask(projectId, "Design", null);
        long secondTask = createTask(projectId, "Build", firstTask);

        authorized(post("/api/tasks"), taskBody(projectId, "Invalid dates", null, "2026-02-10", "2026-02-01"))
                .andExpect(status().isBadRequest());

        authorized(put("/api/tasks/" + firstTask), taskBody(projectId, "Design", secondTask, null, null))
                .andExpect(status().isBadRequest());

        authorized(delete("/api/tasks/" + firstTask)).andExpect(status().isConflict());
        authorized(delete("/api/projects/" + projectId)).andExpect(status().isConflict());

        authorized(patch("/api/tasks/" + firstTask + "/status"), Map.of("status", "COMPLETED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"));

        authorized(get("/api/tasks").param("projectId", String.valueOf(projectId)).param("status", "COMPLETED"))
                .andExpect(jsonPath("$", hasSize(1)));

        authorized(get("/api/projects/" + projectId))
                .andExpect(jsonPath("$.totalTasks").value(2))
                .andExpect(jsonPath("$.completedTasks").value(1))
                .andExpect(jsonPath("$.progressPercent").value(50));

        authorized(delete("/api/tasks/" + secondTask)).andExpect(status().isNoContent());
        authorized(delete("/api/tasks/" + firstTask)).andExpect(status().isNoContent());
        authorized(delete("/api/projects/" + projectId)).andExpect(status().isNoContent());
    }

    @Test
    void isolatesDataBetweenUsers() throws Exception {
        long projectId = createProject("Private project");
        String otherToken = registerAndLogin("other-" + UUID.randomUUID() + "@example.com");

        mockMvc.perform(get("/api/projects/" + projectId).header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/projects/" + projectId).header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/projects").header("Authorization", "Bearer " + otherToken))
                .andExpect(jsonPath("$", hasSize(0)));
    }

    private long createProject(String name) throws Exception {
        String response = authorized(post("/api/projects"), projectBody(name))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asLong();
    }

    private long createTask(long projectId, String description, Long predecessorId) throws Exception {
        String response = authorized(post("/api/tasks"), taskBody(projectId, description, predecessorId, null, null))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response).get("id").asLong();
    }

    private Map<String, Object> projectBody(String name) {
        return Map.of("name", name, "description", "Test project", "status", "ACTIVE", "budget", 1000.50);
    }

    private Map<String, Object> taskBody(long projectId, String description, Long predecessorId, String start, String end) {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("description", description);
        body.put("projectId", projectId);
        body.put("status", "PENDING");
        body.put("predecessorId", predecessorId);
        body.put("startDate", start);
        body.put("endDate", end);
        return body;
    }

    private String registerAndLogin(String userEmail) throws Exception {
        anonymous(post("/auth/register"), Map.of("name", "Test User", "email", userEmail, "password", "secret1"))
                .andExpect(status().isCreated());
        String response = anonymous(post("/auth/login"), Map.of("email", userEmail, "password", "secret1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        JsonNode node = objectMapper.readTree(response);
        return node.get("token").asText();
    }

    private ResultActions authorized(MockHttpServletRequestBuilder builder) throws Exception {
        return mockMvc.perform(builder.header("Authorization", "Bearer " + token));
    }

    private ResultActions authorized(MockHttpServletRequestBuilder builder, Object body) throws Exception {
        return mockMvc.perform(builder.header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    private ResultActions anonymous(MockHttpServletRequestBuilder builder, Object body) throws Exception {
        return mockMvc.perform(builder.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body)));
    }
}
