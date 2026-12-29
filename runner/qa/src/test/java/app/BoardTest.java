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
        return request(method, "/cards"+path, key, "{\"title\":\"First\",\"status\":\"" + status + "\"}");
    }

    HttpResponse<String> request(String method, String path, String key, String body) throws Exception {
        return client.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
            .header("Content-Type", "application/json").header("X-Editor", key)
            .method(method, HttpRequest.BodyPublishers.ofString(body))
            .build(), HttpResponse.BodyHandlers.ofString());
    }

    @Test void accessAndPersistence() throws Exception {
        assertEquals(403, call("POST","","","Done").statusCode());
        assertEquals(400, call("POST","","localqa","Unknown").statusCode());
        assertEquals(201, call("POST","","localqa","To do").statusCode());
        assertEquals(204, call("PUT","/1","localqa","Done").statusCode());
        assertEquals(403, call("PUT","/1","viewer","To do").statusCode());
        assertTrue(call("GET","","","").body().contains("Done"));
        String first = """
            {"title":"First","status":"Done","amountCents":2315,"stock":5}
            """;
        String next = """
            {"title":"Next","status":"To do","amountCents":785,"stock":6}
            """;
        assertEquals(204,request("PUT","/cards/1","localqa",first).statusCode());
        assertEquals(201,request("POST","/cards","localqa",next).statusCode());
        assertEquals(403,request("PUT","/cards/1","viewer",next).statusCode());
        assertEquals(400,request("POST","/cards","localqa",next.replace("785","-1")).statusCode());
        assertEquals(400,request("POST","/cards","localqa",next.replace("785","1.5")).statusCode());
        var summary = request("GET","/summary","","").body();
        assertTrue(summary.contains("\"totalCents\":3100"),summary);
        assertTrue(summary.contains("\"stock\":11"),summary);
        assertTrue(summary.contains("\"lowStockCount\":1"),summary);
    }
}
