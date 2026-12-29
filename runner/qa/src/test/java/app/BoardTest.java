package app;

import java.net.URI;
import java.net.http.*;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.beans.factory.annotation.Value;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {"editor.token=localqa","spring.datasource.url=jdbc:h2:mem:test;DB_CLOSE_DELAY=-1"})
class BoardTest {
    @Value("${local.server.port}") int port;
    final HttpClient client = HttpClient.newHttpClient();

    HttpResponse<String> call(String method, String path, String key, String status) throws Exception {
        return client.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/cards" + path))
            .header("Content-Type", "application/json").header("X-Editor", key)
            .method(method, HttpRequest.BodyPublishers.ofString("{\"title\":\"First\",\"status\":\"" + status + "\"}"))
            .build(), HttpResponse.BodyHandlers.ofString());
    }

    @Test void accessAndPersistence() throws Exception {
        assertEquals(403, call("POST","","","Done").statusCode());
        assertEquals(400, call("POST","","localqa","Unknown").statusCode());
        assertEquals(201, call("POST","","localqa","To do").statusCode());
        assertEquals(204, call("PUT","/1","localqa","Done").statusCode());
        assertEquals(403, call("PUT","/1","viewer","To do").statusCode());
        assertTrue(call("GET","","","").body().contains("Done"));
    }
}
