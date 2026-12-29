package io.devforge.runner;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Local adapter for the runner process. Only typed jobs cross this boundary;
 * no shell expressions, model tools, paths or host credentials.
 */
@Component
public class Runner {
    public static final ScopedValue<java.util.function.Consumer<String>> PROGRESS = ScopedValue.newInstance();
    private static final Map<String,String> MARKERS=Map.of(
        "progress:checkout","Acceptance tests locked. Scanning the clean Git checkout.",
        "progress:sandbox","Running the build, JUnit and browser tests in gVisor.",
        "progress:reports","Collecting build reports and software bill of materials.",
        "progress:sign","Signing the tested image and commit.",
        "progress:health","Verifying image identity and checking the staged service."
    );

    private final Path directory = (Files.isDirectory(Path.of("runner"))
        ? Path.of("runner") : Path.of("../runner")).toAbsolutePath().normalize();
    private final JsonMapper json = JsonMapper.builder().build();

    public Map<String,Object> execute(String runId, String projectId, String name,
            String brief, List<Map<String,Object>> stories, int attempt) throws Exception {
        return execute(runId,projectId,name,brief,stories,attempt,Map.of());
    }

    public Map<String,Object> template() {
        return Map.of("heading","","itemLabel","card","subtitle","","accent","#2157c9",
            "sampleCard","","descriptionLabel","");
    }

    public Map<String,Object> execute(String runId, String projectId, String name,
            String brief, List<Map<String,Object>> stories, int attempt,
            Map<String,String> replacements) throws Exception {
        // The brief is intentionally not shared with the worker. Only approved stories are inputs.
        return response("build", Map.of("run",runId, "project",projectId,
                "name",name, "stories",stories, "attempt",attempt, "fields", replacements));
    }

    public Map<String,Object> stage(String runId, String projectId, String commit, String digest) throws Exception {
        return response("stage", Map.of("run",runId, "project",projectId, "commit",commit,"digest",digest));
    }

    public byte[] archive(String runId) throws Exception {
        return call("archive", Map.of("run",runId));
    }

    public ResponseEntity<String> preview(String runId) throws Exception {
        String html = new String(call("preview",Map.of("run",runId)), StandardCharsets.UTF_8);
        return ResponseEntity.ok().contentType(new MediaType(MediaType.TEXT_HTML,StandardCharsets.UTF_8))
            .cacheControl(CacheControl.noStore())
            .header("Content-Security-Policy","sandbox allow-scripts; default-src 'none'; style-src 'unsafe-inline'; script-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
            .header("Referrer-Policy","no-referrer")
            .body(html);
    }

    private Map<String,Object> response(String action, Map<String,?> input) throws Exception {
        return json.readValue(call(action, input),new TypeReference<>() {});
    }

    private byte[] call(String action, Map<String,?> input) throws Exception {
        ProcessBuilder builder = new ProcessBuilder("python3","-E","-s","service.py",action);
        builder.directory(directory.toFile());
        builder.environment().keySet().retainAll(Set.of("PATH","HOME","DOCKER_HOST","BUILDX_CONFIG","XDG_RUNTIME_DIR","LANG"));
        var onProgress = PROGRESS.orElse(message -> {});
        Process child = builder.start();
        try {
            var progress = new FutureTask<Void>(() -> {
                try (var reader = child.errorReader(StandardCharsets.UTF_8)) {
                    for (String line; (line = reader.readLine()) != null;) {
                        var message = MARKERS.get(line);
                        if (message != null) onProgress.accept(message);
                    }
                }
                return null;
            });
            Thread.startVirtualThread(progress);
            var output = new FutureTask<>(() -> child.getInputStream().readAllBytes());
            Thread.startVirtualThread(output);
            try(var request = child.getOutputStream()) {
                request.write(json.writeValueAsBytes(input));
            }
            if (!child.waitFor(360,TimeUnit.SECONDS)) throw new IOException("Runner timed out");
            if (child.exitValue()!=0) throw new IOException("Runner action failed");
            progress.get(5,TimeUnit.SECONDS);
            return output.get(5,TimeUnit.SECONDS);
        } finally {
            child.destroyForcibly();
        }
    }
}
