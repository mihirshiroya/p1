package io.devforge.run;

import java.util.*;
import org.springframework.web.bind.annotation.*;
import static io.devforge.run.Checkpoint.*;

@RestController
@RequestMapping("/api/v1")
class ScopeController {
    private final RunStore store;
    private final Product product;
    ScopeController(RunStore store,Product product) { this.store=store; this.product=product; }

    record Vote(Boolean approved,String hash,String comment) {
        Decision validate(String id,String currentId,String hashNow,String user) {
            check(currentId.equals(id) && hashNow.equals(hash),"Review the current revision first");
            check(approved!=null,"Select approve or reject");
            var note=comment==null?"":comment.strip();
            check(note.length()<=800 && (approved || !note.isEmpty()),"Rejections require feedback up to 800 characters");
            return new Decision(id,approved,hash,note,user,RunStore.now());
        }
    }
    record Answer(String answer) {}
    record Edit(String hash,List<Story> stories) {}

    @PostMapping("/questions/{id}/answer")
    Map<String,Object> answer(@PathVariable String id,@RequestBody Answer input) {
        return store.view(store.revise(id,"ANSWERED",(r,user)->{
            var data=r.data();
            check("WAITING_FOR_ANSWER".equals(r.status()),"No questions pending");
            check(text(input.answer(),800),"Provide an answer up to 800 characters");
            var questions=data.specs.getLast().questions();
            check(questions.stream().anyMatch(q->q.id().equals(id)) && !data.answers.containsKey(id),"Question no longer pending");
            data.answers.put(id,input.answer().strip());
            boolean done=questions.stream().allMatch(q->data.answers.containsKey(q.id()));
            return new Activity.Next("Product",done?"DRAFT":"WAITING_FOR_ANSWER",done?"All questions answered. Revising requirements.":"Answer recorded.");
        },"OWNER","MAINTAINER"));
    }

    @PostMapping("/spec-revisions/{id}/edit")
    Map<String,Object> edit(@PathVariable String id,@RequestBody Edit input) {
        return store.view(store.revise(id,"SPEC_EDITED",(r,user)->{
            check("SPEC_REVIEW".equals(r.status()),"No requirements awaiting review");
            var current=r.data().specs.getLast();
            check(id.equals(current.id()) && current.hash().equals(input.hash()),"Revision has changed");
            var replacement=product.document(r.data(),input.stories(),List.of());
            r.data().specs.add(replacement);
            store.index(replacement.id(),r.id());
            return product.ready(replacement);
        },"OWNER","MAINTAINER"));
    }

    @PostMapping("/spec-revisions/{id}/decision")
    Map<String,Object> decide(@PathVariable String id,@RequestBody Vote vote) {
        return store.view(store.revise(id,"SPEC_DECISION",(r,user)->{
            check("SPEC_REVIEW".equals(r.status()),"No requirements awaiting review");
            var spec=r.data().specs.getLast();
            var decision=vote.validate(id,spec.id(),spec.hash(),user);
            r.data().decisions.add(decision);
            return decision.approved()
                ? new Activity.Next("Architect","DRAFT","Requirements approved. Preparing design.")
                : new Activity.Next("Product","DRAFT","Requirements rejected. Revising stories.");
        },"OWNER","REVIEWER"));
    }
}
