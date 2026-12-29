package io.devforge.run;

import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class DesignController {
    private final RunStore store;
    DesignController(RunStore store) { this.store=store; }

    @PostMapping("/design-revisions/{id}/decision")
    Map<String,Object> decide(@PathVariable String id,@RequestBody ScopeController.Vote vote) {
        return store.view(store.revise(id,"DESIGN_DECISION",(r,user)->{
            Checkpoint.check("DESIGN_REVIEW".equals(r.status()),"No design awaiting review");
            var design=r.data().designs.getLast();
            var decision=vote.validate(id,design.id(),design.hash(),user);
            r.data().decisions.add(decision);
            if (!decision.approved()) return new Activity.Next("Architect","DRAFT","Design rejected. Revising task plan.");
            r.data().approved();
            return new Activity.Next("QA","BUILDING","Design approved. Preparing protected acceptance tests.");
        },"OWNER","REVIEWER"));
    }
}
