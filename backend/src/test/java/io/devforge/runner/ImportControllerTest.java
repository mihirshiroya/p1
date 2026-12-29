package io.devforge.runner;

import java.io.*;
import java.nio.file.*;
import java.util.zip.*;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

class ImportControllerTest {
    @Test void rejectsUnsupportedModifiedAndEscapingEntries() {
        for(String file:new String[]{"unknown.py","../project.json","/package.json","src/main/java/app/Board.java"}) {
            assertThrows(ResponseStatusException.class,()->ImportController.inspect(sample(file)));
        }
    }

    @Test void acceptsCurrentTemplateAndMatchingScope() throws Exception {
        var src=ImportController.inspect(sample(""));
        assertEquals("Board",src.name());
        assertEquals(1,src.stories().size());
    }

    InputStream sample(String extra) throws Exception {
        var stream=new ByteArrayOutputStream();
        var root=Files.isDirectory(Path.of("runner")) ? Path.of("runner") : Path.of("../runner");
        try (var zip=new ZipOutputStream(stream)) {
            for (String group:new String[]{"template","qa","developer"}) {
                var dir=root.resolve(group);
                try(var tree=Files.walk(dir)) {
                    for(var file:tree.filter(Files::isRegularFile).toList()) {
                        String name=dir.relativize(file).toString();
                        if (!name.equals(extra)) {
                            zip.putNextEntry(new ZipEntry(name));
                            zip.write(Files.readAllBytes(file));
                        }
                    }
                }
            }
            String scope="""
                [{"id":"US-1","title":"Create","criteria":["Persist cards"]}]
                """;
            zip.putNextEntry(new ZipEntry("criteria.json"));
            zip.write(scope.getBytes());
            zip.putNextEntry(new ZipEntry("acceptance.json"));
            zip.write("{\"kind\":\"board\"}".getBytes());
            zip.putNextEntry(new ZipEntry("project.json"));
            zip.write(("{\"name\":\"Board\",\"fields\":{},\"stories\":"+scope+"}").getBytes());
            if (!extra.isEmpty()) {
                zip.putNextEntry(new ZipEntry(extra));
                zip.write("unexpected".getBytes());
            }
        }
        return new ByteArrayInputStream(stream.toByteArray());
    }
}
