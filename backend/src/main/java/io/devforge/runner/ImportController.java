package io.devforge.runner;

import io.devforge.project.Access;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

/** Baseline the supported export format only. No uploaded file is extracted or executed. */
@RestController
@RequestMapping("/api/v1/projects/{project}")
public class ImportController {
    private static final Set<String> HANDOVER = Set.of("branch.bundle","test-report.json","build.log",
            "release.json","public.pem","release.sig","sbom.json","deployed.json");
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private final Access access;
    private final Runner runner;

    ImportController(Access access, Runner runner) {
        this.access=access;
        this.runner=runner;
    }

    record Story(String id, String title, List<String> criteria) {}
    record Source(String name, List<Story> stories, Map<String,String> fields) {}

    static void check(boolean ok, String detail) {
        if (!ok) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,detail);
    }

    static Source inspect(InputStream stream) throws IOException {
        Map<String,byte[]> files = new HashMap<>();
        try (var zip = new ZipInputStream(stream)) {
            int count=0, remaining=4*1024*1024;
            for (ZipEntry entry; (entry=zip.getNextEntry())!=null;) {
                String name=entry.getName();
                check(++count<=80 && !name.contains("..") && !name.startsWith("/") &&
                    !name.contains("\\") && !files.containsKey(name),"Unexpected archive path or entry count");
                byte[] data=zip.readNBytes(remaining+1);
                remaining-=data.length;
                check(remaining>=0,"Archive exceeds 4 MiB unpacked");
                if (!entry.isDirectory()) files.put(name,data);
            }
        }
        check(files.containsKey("pom.xml") && files.containsKey("package.json") &&
              files.containsKey("project.json"),"Choose a DevForge Spring Boot and React board export.");
        // Match paths exclusively against the trusted template. Never resolve a user-provided path.
        var root = Files.isDirectory(Path.of("runner")) ? Path.of("runner") : Path.of("../runner");
        for (String group:List.of("template","qa","developer")) {
            var dir=root.resolve(group);
            try(var tree = Files.walk(dir)) {
                for (var file:tree.filter(Files::isRegularFile).toList()) {
                    String name=dir.relativize(file).toString();
                    check(Arrays.equals(Files.readAllBytes(file),files.remove(name)),
                          "Modified or incompatible starter file: " + name);
                }
            }
        }
        var source=JSON.readValue(files.remove("project.json"),Source.class);
        check(source!=null && source.name()!=null && source.name().length()<=80 &&
            source.stories()!=null && !source.stories().isEmpty() && source.stories().size()<=12,
            "Invalid scope or project name.");
        for (int i=0;i<source.stories().size();i++) {
            var story=source.stories().get(i);
            check(story!=null && ("US-"+(i+1)).equals(story.id()) &&
                story.title()!=null && story.title().length()<=500 &&
                story.criteria()!=null && !story.criteria().isEmpty() && story.criteria().size()<=20 &&
                story.criteria().stream().allMatch(c -> c!=null && c.length()<=1000),"Invalid story data.");
        }
        check(files.containsKey("criteria.json") &&
            JSON.readTree(files.remove("criteria.json")).equals(JSON.valueToTree(source.stories())),
            "Protected criteria and project scope differ.");
        check(files.containsKey("acceptance.json") && source.fields()!=null &&
            Objects.equals(source.fields().getOrDefault("kind","board"),
                JSON.readTree(files.remove("acceptance.json")).path("kind").asString("")),
            "Protected starter selection differs from project settings.");
        check(HANDOVER.containsAll(files.keySet()),"Unexpected files in export.");
        check(source.fields()!=null && Set.of("heading","subtitle","itemLabel","sampleCard","accent","descriptionLabel","kind")
            .containsAll(source.fields().keySet()) &&
            source.fields().values().stream().allMatch(v->v!=null && v.length()<=300),"Unsupported board settings.");
        check(Set.of("board","expense","inventory").contains(source.fields().getOrDefault("kind","board")),
            "Unsupported template.");
        return source;
    }

    @PostMapping(value="/imports", consumes="multipart/form-data")
    public Map<String,Object> baseline(@PathVariable String project, @RequestParam MultipartFile file) throws Exception {
        access.require(project,"OWNER","MAINTAINER");
        Source src;
        try {
            src=inspect(file.getInputStream());
        } catch (IOException | IllegalArgumentException | tools.jackson.core.JacksonException badInput) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,"Invalid board ZIP or JSON data.");
        }
        access.audit(project,"IMPORT_STARTED","Checking the board export");
        var stories=src.stories().stream().map(s -> Map.<String,Object>of(
                "id",s.id(),"title",s.title(),"criteria",s.criteria())).toList();
        var result=runner.execute("import-"+UUID.randomUUID(),project,src.name(),"",stories,0,src.fields());
        access.require(project,"OWNER","MAINTAINER");
        access.audit(project,Boolean.TRUE.equals(result.get("passed"))?"IMPORT_VERIFIED":"IMPORT_FAILED",
                result.get("commit").toString());
        return Map.of("name",src.name(),"kind",src.fields().getOrDefault("kind","board"),"stories",stories,"commit",result.get("commit"),
            "checks",result.get("checks"),"passed",result.get("passed"),"reason",result.get("reason"));
    }
}
