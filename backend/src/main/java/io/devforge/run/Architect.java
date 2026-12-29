package io.devforge.run;

import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import static io.devforge.run.Checkpoint.*;

@Component
final class Architect extends PlanningAgent {
    record Plan(String openapi,String schema,List<Task> tasks) {}
    Architect(ModelGateway gateway) { super(gateway); }
    public String name() { return "Architect"; }

    @Override Next plan(Job job) {
        var data=job.data();
        var spec=data.specs.getLast();
        var feedback=data.decisions.getLast().comment();
        var plan=gateway.generate(job,"""
                Design a Spring Boot, PostgreSQL, React application using these approved stories.
                Return OpenAPI 3.1 YAML (include paths and link to story IDs), an additive SQL schema,
                and an acyclic graph of up to 40 implementation tasks. Give every story at least one task.
                Tasks must have unique IDs T-1, T-2, etc. dependsOn must contain only task IDs.
                Keep the fixed board contract and cards table from the template. The developer can
                customize the heading, subtitle, item label, description label, accent, and sample card.
                """,Map.of("spec",spec,"feedback",feedback,
                        "template",offline(spec.stories(),""),"previous",data.designs.isEmpty()?List.of():List.of(data.designs.getLast())),
                Plan.class,()->offline(spec.stories(),feedback));
        validate(plan,spec.stories());
        var doc=new Design(RunStore.uid(),data.designs.size()+1,gateway.hash(spec.hash(),plan),RunStore.now(),
                plan.openapi,plan.schema,plan.tasks);
        data.designs.add(doc);
        return new Next(name(),"DESIGN_REVIEW","Design v"+doc.version()+" ready. "+plan.tasks.size()+" tasks validated.");
    }

    static void validate(Plan plan,List<Story> stories) {
        if (plan==null || !text(plan.openapi,32000) || !plan.openapi.contains("openapi") || !plan.openapi.contains("paths")
                || !text(plan.schema,15000) || plan.tasks==null || plan.tasks.isEmpty() || plan.tasks.size()>40)
            throw new Failure("Design must include an API contract, schema and 1–40 tasks.");
        var storyIds=stories.stream().map(Story::id).collect(Collectors.toSet());
        Set<String> covered=new HashSet<>();
        Map<String,List<String>> edges=new HashMap<>();
        for (var task:plan.tasks) {
            if (task==null || !text(task.id(),24) || !task.id().matches("T-[1-9][0-9]*") || !text(task.title(),500)
                    || !storyIds.contains(task.storyId()) || task.dependsOn()==null
                    || new HashSet<>(task.dependsOn()).size()!=task.dependsOn().size()
                    || edges.put(task.id(),task.dependsOn())!=null) throw new Failure("Invalid task or story reference.");
            covered.add(task.storyId());
        }
        if (!covered.equals(storyIds)) throw new Failure("Every story requires a task.");
        for (var dependencies : edges.values()) {
            if (!edges.keySet().containsAll(dependencies)) throw new Failure("A prerequisite task is missing.");
        }
        Set<String> done=new HashSet<>();
        while (!edges.isEmpty()) {
            boolean progress=edges.entrySet().removeIf(e->done.containsAll(e.getValue()) && done.add(e.getKey()));
            if (!progress) throw new Failure("The design contains a dependency cycle.");
        }
    }

    static Plan offline(List<Story> stories,String feedback) {
        var first=stories.getFirst().id();
        var tasks=new ArrayList<Task>();
        tasks.add(new Task("T-1","Define card storage and request validation",first,List.of()));
        tasks.add(new Task("T-2","Implement card endpoints and editor access",first,List.of("T-1")));
        tasks.add(new Task("T-3","Render the board and status columns",first,List.of("T-1")));
        for (var story:stories) {
            tasks.add(new Task("T-"+(tasks.size()+1),story.title(),story.id(),List.of("T-2","T-3")));
        }
        if (!feedback.isBlank()) tasks.add(new Task("T-"+(tasks.size()+1),
                "Review change request — "+ModelGateway.redact(feedback.substring(0,Math.min(feedback.length(),400))),
                first,tasks.stream().skip(3).map(Task::id).toList()));
        var links=stories.stream().map(Story::id).collect(Collectors.joining(", "));
        return new Plan("""
            openapi: 3.1.0
            info: {title: Project board, version: 1.0.0}
            x-stories: [%s]
            paths:
              /cards:
                get:
                  responses:
                    '200': {description: All cards}
                post:
                  security: [{Editor: []}]
                  requestBody: {$ref: '#/components/requestBodies/Card'}
                  responses:
                    '201': {description: Created}
                    '403': {description: Editor access required}
              /cards/{id}:
                put:
                  parameters:
                    - {name: id, in: path, required: true, schema: {type: integer}}
                  security: [{Editor: []}]
                  requestBody: {$ref: '#/components/requestBodies/Card'}
                  responses:
                    '204': {description: Updated}
                    '403': {description: Editor access required}
            components:
              securitySchemes:
                Editor: {type: apiKey, in: header, name: X-Editor}
              requestBodies:
                Card:
                  required: true
                  content:
                    application/json:
                      schema:
                        type: object
                        required: [title, status]
                        properties:
                          title: {type: string, minLength: 1, maxLength: 200}
                          status: {type: string, enum: [To do, In progress, Done]}
            """.formatted(links),"""
            -- Shared by %s
            CREATE TABLE cards (
              id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
              title VARCHAR(200) NOT NULL,
              status VARCHAR(20) NOT NULL
            );
            """.formatted(links),tasks);
    }
}
