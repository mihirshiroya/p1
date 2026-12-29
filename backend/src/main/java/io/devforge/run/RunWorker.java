package io.devforge.run;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name="forge.worker.enabled",matchIfMissing=true)
class RunWorker {
    private final RunStore store;
    private final Map<String,Activity> agents;
    private final Map<String,RunStore.Claim> active = new ConcurrentHashMap<>();
    private final Semaphore slots = new Semaphore(20);

    private final boolean temporal;

    RunWorker(RunStore store, List<Activity> activities, Environment env) {
        this.temporal=env.matchesProfiles("temporal");
        this.store = store;
        agents = activities.stream().collect(Collectors.toMap(Activity::name, Function.identity()));
    }

    @Scheduled(fixedDelay=500)
    void poll() {
        if (temporal) return;
        for (String id: store.due()) {
            if (!slots.tryAcquire()) break;
            Thread.startVirtualThread(() -> {
                try {
                    advance(id);
                } catch (RuntimeException ex) {
                    LoggerFactory.getLogger(getClass()).error("Claim failed for {}",id,ex);
                } finally {
                    slots.release();
                }
            });
        }
    }

    boolean advance(String id) {
        var claim=store.claim(id,agents);
        if (claim==null) return false;
        active.put(id,claim);
        try {
            work(claim,agents.get(claim.row().agent()));
            return true;
        } finally {
            active.remove(id,claim);
        }
    }

    @Scheduled(fixedDelay=15000)
    void heartbeat() {
        active.values().forEach(store::renew);
    }

    void work(RunStore.Claim claim, Activity activity) {
        Activity.Next next;
        try {
            next = activity.execute(claim.job());
        } catch (Exception ex) {
            // Model responses and runner exceptions may contain secrets. Never echo them to logs.
            var kind = ex.getClass().getSimpleName();
            String error = ex instanceof Activity.Failure ? ex.getMessage() : "Activity failed (" + kind + ").";
            next = new Activity.Next(activity.name(),"FAILED",error);
        }
        store.finish(claim,next);
    }
}
