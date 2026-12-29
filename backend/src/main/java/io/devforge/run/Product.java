package io.devforge.run;

import java.util.*;
import org.springframework.stereotype.Component;
import static io.devforge.run.Checkpoint.*;
import static io.devforge.run.RunStore.*;

@Component
final class Product extends PlanningAgent {
    record Draft(List<Story> stories, List<String> questions) {}

    Product(ModelGateway gateway) { super(gateway); }
    public String name() { return "Product"; }

    @Override Next plan(Job job) {
        var data=job.data();
        var previous=data.specs.isEmpty() ? List.of() : data.specs.getLast().stories();
        var feedback=data.decisions.isEmpty() ? "" : data.decisions.getLast().comment();
        var answered=new LinkedHashMap<String,String>();
        for (var prior:data.specs) {
            for (var q:prior.questions()) {
                if (data.answers.containsKey(q.id())) answered.put(q.text(),data.answers.get(q.id()));
            }
        }
        var draft=gateway.generate(job, """
                Convert this brief into up to 12 testable user stories with IDs US-1, US-2, etc.
                Each needs a title and one or more observable acceptance criteria. Revise prior stories using
                feedback and answered questions. Ask only essential unresolved questions (up to five).
                The build target is a project board with editable cards, optional description field, three
                status columns and an editor key. Include only implementable stories. If users request
                incompatible features, ask which work items they would like to manage on a board.
                """,Map.of("project",job.name(),"brief",job.brief(),"previous",previous,
                    "feedback",feedback,"answers",answered),Draft.class,()->offline(job,feedback));
        if (draft.questions()==null || draft.questions().size()>5 || draft.questions().stream().anyMatch(q->!text(q,500)))
            throw new Failure("Invalid questions in model response.");
        var questions=draft.questions().stream().map(q->new Question(uid(),q)).toList();
        var spec=document(data,draft.stories(),questions);
        data.specs.add(spec);
        return ready(spec);
    }

    Next ready(Spec spec) {
        if (spec.questions().isEmpty()) return new Next(name(),"SPEC_REVIEW","Requirements v"+spec.version()+" ready for approval.");
        return new Next(name(),"WAITING_FOR_ANSWER","Requirements v"+spec.version()+" need clarification.");
    }

    Spec document(Checkpoint data,List<Story> stories,List<Question> questions) {
        check(stories!=null && !stories.isEmpty() && stories.size()<=12,"Provide 1 to 12 stories");
        for (int i=0;i<stories.size();i++) {
            var s=stories.get(i);
            check(s!=null && ("US-"+(i+1)).equals(s.id()) && text(s.title(),500),"Use consecutive story IDs and a title");
            check(s.criteria()!=null && !s.criteria().isEmpty() && s.criteria().size()<=20
                && s.criteria().stream().allMatch(c->text(c,1000)),"Each story needs 1 to 20 criteria up to 1000 characters each");
        }
        return new Spec(uid(),data.specs.size()+1,gateway.hash(stories,questions,data.answers),now(),stories,questions);
    }

    private Draft offline(Job job,String feedback) {
        var brief=ModelGateway.redact(job.brief()).strip();
        boolean board=brief.toLowerCase(Locale.ROOT).matches("(?s).*\\b(boards?|kanban|cards?|tasks?|todos?)\\b.*");
        var questions=job.data().answers.isEmpty() && (!board || brief.contains("?"))
                ? List.of("The local template builds a task board. What should its cards track for "+job.name()+"?")
                : List.<String>of();
        var criteria=new ArrayList<>(List.of("The board shows the project title and the approved scope.",
                "An editor can add a named card to To do. Blank titles are rejected."));
        job.data().answers.values().forEach(a->criteria.add("Display this clarification on the board — "+ModelGateway.redact(a)));
        int regression=brief.indexOf("Include the following regression scenario in the acceptance criteria:");
        if (regression>=0) {
            String scenario=brief.substring(regression).strip();
            for (int i=0;i<Math.min(2400,scenario.length());i+=800)
                criteria.add(scenario.substring(i,Math.min(scenario.length(),i+800)));
        }
        if (!feedback.isBlank() && !job.data().specs.isEmpty()) {
            // Preserve manual edits when a reviewer returns a draft to Product.
            var revised=new ArrayList<>(job.data().specs.getLast().stories());
            var original=revised.getFirst();
            var amended=new ArrayList<>(original.criteria());
            if (amended.size()==20) throw new Failure("Edit the story before adding more review notes.");
            amended.add("Display this review note on the board — "+ModelGateway.redact(feedback));
            revised.set(0,new Story(original.id(),original.title(),amended));
            return new Draft(revised,List.of());
        }
        return new Draft(List.of(
            new Story("US-1","Create cards on the "+job.name()+" board",criteria),
            new Story("US-2","Move a card and keep its progress",List.of(
                "An editor can move a card from To do to In progress or Done.",
                "Reloading the board preserves the updated status.")),
            new Story("US-3","Protect the board from unauthorized changes",List.of(
                "Viewers can read cards without an editor key.",
                "A viewer update returns HTTP 403 and leaves the card unchanged."))
        ),questions);
    }
}
