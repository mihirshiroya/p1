package io.devforge.run;

import io.devforge.project.Access;
import java.io.IOException;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/v1")
class RunController {
    private final RunStore store;
    private final Access access;
    private final Set<Subscription> streams = ConcurrentHashMap.newKeySet();

    RunController(RunStore store,Access access) {
        this.store=store;
        this.access=access;
    }

    @GetMapping("/runs")
    List<Map<String,Object>> runs() { return store.list(); }

    @GetMapping("/runs/{id}")
    Map<String,Object> get(@PathVariable String id) { return store.view(id); }

    @PostMapping("/projects/{project}/runs")
    Map<String,Object> start(@PathVariable String project,@RequestHeader("Idempotency-Key") String key) {
        return get(store.start(project,key));
    }

    @PostMapping("/runs/{id}/{command:pause|resume|cancel}")
    Map<String,Object> control(@PathVariable String id,@PathVariable String command) {
        store.control(id,command);
        return get(id);
    }

    @GetMapping("/runs/{id}/{section:evidence|diff|costs}")
    Object section(@PathVariable String id,@PathVariable String section) {
        var run=get(id);
        if ("costs".equals(section)) return run.get("costs");
        if (!(run.get("evidence") instanceof Map<?,?> evidence)) return Map.of();
        return section.equals("diff") ? Map.of("diff",evidence.get("diff")) : evidence;
    }

    private static class Subscription {
        final String id, user;
        final SseEmitter stream = new SseEmitter(300000L);
        long cursor;
        long lastSend;
        Subscription(String id,String user,long after) { this.id=id; this.user=user; cursor=after; }
    }

    @GetMapping(value="/runs/{id}/events",produces=MediaType.TEXT_EVENT_STREAM_VALUE)
    SseEmitter events(@PathVariable String id, @RequestHeader(value="Last-Event-ID",required=false) Long cursor,
                      @RequestParam(defaultValue="0") long after) {
        get(id);
        var s = new Subscription(id,access.user(),cursor==null ? after : cursor);
        s.stream.onCompletion(()->streams.remove(s));
        s.stream.onTimeout(()->streams.remove(s));
        s.stream.onError(err->streams.remove(s));
        send(s);
        streams.add(s);
        return s.stream;
    }

    @Scheduled(fixedDelay=750)
    void broadcast() { streams.forEach(this::send); }

    private void send(Subscription s) {
        try {
            if (!store.member(s.id,s.user)) {
                streams.remove(s);
                s.stream.complete();
                return;
            }
            for (var e:store.events(s.id,s.cursor)) {
                s.stream.send(SseEmitter.event().id(Long.toString(e.id())).data(e));
                s.cursor=e.id();
                s.lastSend=System.currentTimeMillis();
            }
            if (s.lastSend+15000<System.currentTimeMillis()) {
                s.stream.send(SseEmitter.event().comment("heartbeat"));
                s.lastSend=System.currentTimeMillis();
            }
        } catch(IOException|IllegalStateException closed) { streams.remove(s); }
    }
}
