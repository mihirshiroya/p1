package io.devforge.run;

import io.temporal.activity.ActivityInterface;
import io.temporal.activity.ActivityOptions;
import io.temporal.client.*;
import io.temporal.common.RetryOptions;
import io.temporal.serviceclient.*;
import io.temporal.worker.WorkerFactory;
import io.temporal.workflow.*;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Temporal drives one contiguous stretch of work at a time. A pause, review
 * boundary or budget stop ends the stretch. A decision transaction makes the
 * next stretch runnable. Only the run ID enters Temporal history.
 */
@Component
@Profile("temporal")
@ConditionalOnProperty(name="forge.worker.enabled",matchIfMissing=true)
public class TemporalDispatch {
    static final String QUEUE="devforge-agent-v1";
    private final WorkflowServiceStubs service;
    private final WorkflowClient client;
    private final WorkerFactory factory;
    private final RunStore store;

    @WorkflowInterface
    public interface WorkflowRun {
        @WorkflowMethod void execute(String runId);
    }

    @ActivityInterface
    public interface Step {
        boolean advance(String runId);
    }

    public static class WorkflowImpl implements WorkflowRun {
        private final Step step=Workflow.newActivityStub(Step.class, ActivityOptions.newBuilder()
                .setStartToCloseTimeout(Duration.ofMinutes(8))
                .setRetryOptions(RetryOptions.newBuilder().setInitialInterval(Duration.ofSeconds(2))
                        .setMaximumAttempts(3).build()).build());

        @Override public void execute(String runId) {
            // Bound history even if new approved revisions arrive during a run.
            for (int i=0;i<64;i++) if (!step.advance(runId)) return;
            Workflow.continueAsNew(runId);
        }
    }

    TemporalDispatch(RunStore store,RunWorker worker,@Value("${forge.temporal.target:127.0.0.1:7233}") String target) {
        this.store=store;
        service=WorkflowServiceStubs.newServiceStubs(WorkflowServiceStubsOptions.newBuilder().setTarget(target).build());
        client=WorkflowClient.newInstance(service);
        factory=WorkerFactory.newInstance(client);
        var temporal=factory.newWorker(QUEUE);
        temporal.registerWorkflowImplementationTypes(WorkflowImpl.class);
        temporal.registerActivitiesImplementations(new Step() {
            public boolean advance(String id) { return worker.advance(id); }
        });
    }

    @PostConstruct void start() { factory.start(); }
    @PreDestroy void close() { factory.shutdown(); service.shutdown(); }

    @Scheduled(fixedDelay=750)
    void dispatch() {
        for (String id:store.due()) {
            var workflow=client.newWorkflowStub(WorkflowRun.class,WorkflowOptions.newBuilder()
                    .setWorkflowId("devforge-"+id).setTaskQueue(QUEUE).build());
            try {
                WorkflowClient.start(workflow::execute,id);
            } catch (WorkflowExecutionAlreadyStarted active) {
                // Another control plane won dispatch or the previous activity has just checkpointed.
            }
        }
    }
}
