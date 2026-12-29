package io.devforge.run;

import io.devforge.runner.Runner;
import java.util.*;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import static io.devforge.run.Checkpoint.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class BuildAgentsTest {
    @Test void locksAcceptanceCriteriaAndBoundsRepair() throws Exception {
        var checkpoint=new Checkpoint();
        var story=new Story("US-1","Protect writes",List.of("Viewer update denied"));
        checkpoint.specs.add(new Spec("s",1,"hash","",List.of(story),List.of()));
        var job=new Activity.Job("r","p","Demo","Board", "key",checkpoint);
        var gateway=new ModelGateway(JsonMapper.builder().build(),"","","",0);
        var qa=new BuildAgents.QA(gateway);
        var runner=mock(Runner.class);
        var developer=new BuildAgents.Developer(runner,gateway);
        assertThatThrownBy(()->developer.execute(job)).isInstanceOf(Activity.Failure.class);
        verifyNoInteractions(runner);
        assertThat(qa.execute(job).agent()).isEqualTo("Developer");
        assertThat(checkpoint.lockedTests).containsKey(story.id());
        checkpoint.evidence=new HashMap<>(Map.of("passed",false,"repairable",true));
        for (int i=1;i<=3;i++) {
            assertThat(qa.execute(job).agent()).isEqualTo("Developer");
            assertThat(checkpoint.repairs).isEqualTo(i);
        }
        assertThat(qa.execute(job).status()).isEqualTo("FAILED");
        assertThat(checkpoint.evidence.get("reason").toString()).contains("Three repair");
    }
}
