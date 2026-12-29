package io.devforge.run;

import java.util.*;
import org.junit.jupiter.api.Test;
import static io.devforge.run.Checkpoint.*;
import static org.assertj.core.api.Assertions.*;

class ReviewerTest {
    static final String COMMIT="a".repeat(40), DIGEST="sha256:"+"0".repeat(64);
    static Activity.Job build() {
        var d=new Checkpoint();
        d.specs.add(new Spec("s",1,"hash","",List.of(new Story("US-1","Move card",List.of("Reload"))),List.of()));
        d.designs.add(new Design("d",1,"hash2","","openapi","schema",List.of(new Task("T-1","Move","US-1",List.of()))));
        var checks=new HashMap<String,Boolean>();
        Reviewer.REQUIRED.forEach(k->checks.put(k,true));
        d.evidence=new HashMap<>(Map.of("passed",true,"commit",COMMIT,"digest",DIGEST,"findings",List.of(),
                "tests",List.of(Map.of("name","Browser","storyId","US-1","status","PASSED","commit",COMMIT)),"checks",checks));
        return new Activity.Job("r","p","Board","Brief","key",d);
    }

    @Test void everyGateIsMandatoryAndBoundToCommit() {
        var reviewer=new Reviewer();
        assertThat(reviewer.execute(build()).status()).isEqualTo("STAGING");
        for (var key:Reviewer.REQUIRED) {
            var job=build();
            ((Map<?,?>)job.data().evidence.get("checks")).remove(key);
            assertThat(reviewer.execute(job).status()).isEqualTo("FAILED");
        }
        for (var tests:List.of(List.of(),List.of(Map.of("status","FAILED")),
                List.of(Map.of("status","PASSED","storyId","US-1","name","Test")),
                List.of(Map.of("status","PASSED","storyId","US-1","name","Test","commit","stale")))) {
            var job=build();
            job.data().evidence.put("tests",tests);
            assertThat(reviewer.execute(job).status()).isEqualTo("FAILED");
        }
        var missing = build();
        missing.data().evidence=null;
        assertThat(reviewer.execute(missing).status()).isEqualTo("FAILED");
        var critical=build();
        critical.data().evidence.put("findings",List.of(Map.of("severity","CRITICAL")));
        assertThat(reviewer.execute(critical).status()).isEqualTo("FAILED");
    }
}
