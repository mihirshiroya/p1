package io.devforge.run;

import io.devforge.runner.Runner;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static io.devforge.run.ReviewerTest.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class DevOpsTest {
    @Test void bindsToReviewedImageAndPublishesOnlyAfterHealthCheck() throws Exception {
        var runner=mock(Runner.class);
        var agent=new DevOps(runner,null);
        var job=build();
        var e=job.data().evidence;
        new Reviewer().execute(job);
        e.put("commit","b".repeat(40));
        assertThatThrownBy(()->agent.execute(job)).isInstanceOf(Activity.Failure.class);
        verifyNoInteractions(runner);
        e.put("commit",COMMIT);
        String url="/api/v1/runs/r/staging";
        when(runner.stage("r","p",COMMIT,DIGEST))
                .thenReturn(Map.of("commit",COMMIT,"digest",DIGEST,"url",url,"healthy",false))
                .thenReturn(Map.of("commit",COMMIT,"digest",DIGEST,"url",url,"healthy",true));
        assertThat(agent.execute(job).status()).isEqualTo("FAILED");
        assertThat(e).doesNotContainKey("url");
        assertThat(agent.execute(job).status()).isEqualTo("DELIVERED");
        assertThat(e).containsEntry("url",url).containsEntry("healthy",true);
    }
}
