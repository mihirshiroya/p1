package io.devforge.run;

import io.temporal.client.WorkflowOptions;
import io.temporal.testing.TestWorkflowEnvironment;
import io.temporal.testing.WorkflowReplayer;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import static io.devforge.run.TemporalDispatch.*;
import static org.assertj.core.api.Assertions.*;

class TemporalDispatchTest {
    @Test void historyReplaysWithoutReissuingAgentCalls() throws Exception {
        var count=new AtomicInteger();
        try (var test=TestWorkflowEnvironment.newInstance()) {
            var worker=test.newWorker(QUEUE);
            worker.registerWorkflowImplementationTypes(WorkflowImpl.class);
            worker.registerActivitiesImplementations(new Step() {
                public boolean advance(String id) { return count.incrementAndGet()<3; }
            });
            test.start();
            String id="replay-test";
            var workflow=test.getWorkflowClient().newWorkflowStub(WorkflowRun.class,
                    WorkflowOptions.newBuilder().setWorkflowId(id).setTaskQueue(QUEUE).build());
            workflow.execute("run-id");
            assertThat(count.get()).isEqualTo(3);
            WorkflowReplayer.replayWorkflowExecution(test.getWorkflowClient().fetchHistory(id),WorkflowImpl.class);
            assertThat(count.get()).isEqualTo(3);
        }
    }
}
