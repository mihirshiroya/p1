package io.devforge.run;

import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import static io.devforge.run.Checkpoint.*;

@Component
final class Architect extends PlanningAgent {
    record Plan(String openapi,String schema,List<Task> tasks) {}
    record Graph(List<Task> tasks) {}
    Architect(ModelGateway gateway) { super(gateway); }
    public String name() { return "Architect"; }

    @Override Next plan(Job job) {
        var data=job.data();
        var spec=data.specs.getLast();
        var feedback=data.decisions.getLast().comment();
        var template=Template.current(data);
        var fixed=offline(template,spec.stories(),feedback);
        var graph=gateway.generate(job,"""
                Design an acyclic graph of up to 40 implementation tasks for the approved stories.
                Give every story at least one task. Tasks must have unique IDs T-1, T-2, etc.
                dependsOn must contain only task IDs. Respect the fixed API and SQL schema.
                The developer may customize headings, item labels and accent color.
                """,Map.of("spec",spec,"feedback",feedback,"template",fixed,
                        "previous",data.designs.isEmpty()?List.of():List.of(data.designs.getLast())),
                Graph.class,()->new Graph(fixed.tasks));
        // Human approval must bind to the actual contract implemented by the selected template.
        var plan=new Plan(fixed.openapi,fixed.schema,graph.tasks());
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
        return offline(Template.BOARD,stories,feedback);
    }

    static Plan offline(Template template,List<Story> stories,String feedback) {
        var first=stories.getFirst().id();
        var tasks=new ArrayList<Task>();
        String storage=switch(template) {
            case BOARD -> "Define card storage and request validation";
            case EXPENSE -> "Store amounts as whole cents and categories as descriptions";
            case INVENTORY -> "Store unit counts and item locations. Reject negative stock.";
        };
        String display=switch(template) {
            case BOARD -> "Render the board and status columns";
            case EXPENSE -> "Render the expense form with category and amount fields";
            case INVENTORY -> "Render the stock form with location and quantity fields";
        };
        tasks.add(new Task("T-1",storage,first,List.of()));
        tasks.add(new Task("T-2","Implement "+template.item+" writes with editor authorization",first,List.of("T-1")));
        tasks.add(new Task("T-3",display,first,List.of("T-1")));
        if (template!=Template.BOARD) {
            String summary=template==Template.EXPENSE ? "Calculate total spending using integer cents"
                    : "Calculate total units and count stock items at or below five units";
            tasks.add(new Task("T-4",summary,stories.getLast().id(),List.of("T-1")));
        }
        for (var story:stories) {
            var prerequisites=template!=Template.BOARD && story==stories.getLast()
                    ? List.of("T-2","T-3","T-4") : List.of("T-2","T-3");
            tasks.add(new Task("T-"+(tasks.size()+1),story.title(),story.id(),prerequisites));
        }
        if (!feedback.isBlank()) tasks.add(new Task("T-"+(tasks.size()+1),
                "Review change request — "+ModelGateway.redact(feedback.substring(0,Math.min(feedback.length(),400))),
                first,tasks.stream().skip(3).map(Task::id).toList()));
        var links=stories.stream().map(Story::id).collect(Collectors.joining(", "));
        return new Plan("""
            openapi: 3.1.0
            info: {title: %s, version: 1.1.0}
            x-stories: [%s]
            paths:
              /summary:
                get:
                  responses:
                    '200':
                      description: Totals across all cards
                      content:
                        application/json:
                          schema:
                            type: object
                            properties:
                              totalCents: {type: integer, format: int64}
                              stock: {type: integer, format: int64}
                              lowStockCount: {type: integer, description: Count of cards with stock at or below five}
              /cards:
                get:
                  responses:
                    '200':
                      description: All cards in creation order
                      content:
                        application/json:
                          schema:
                            type: array
                            items:
                              allOf:
                                - {$ref: '#/components/schemas/Card'}
                                - type: object
                                  properties:
                                    id: {type: integer, format: int64}
                post:
                  security: [{Editor: []}]
                  requestBody: {$ref: '#/components/requestBodies/Card'}
                  responses:
                    '201': {description: Created}
                    '400': {description: Invalid request}
                    '403': {description: Editor access required}
              /cards/{id}:
                put:
                  parameters:
                    - {name: id, in: path, required: true, schema: {type: integer}}
                  security: [{Editor: []}]
                  requestBody: {$ref: '#/components/requestBodies/Card'}
                  responses:
                    '204': {description: Updated}
                    '400': {description: Invalid request}
                    '403': {description: Editor access required}
                    '404': {description: Card not found}
            components:
              schemas:
                Card:
                  type: object
                  required: [title, status]
                  properties:
                    title: {type: string, minLength: 1, maxLength: 200}
                    status: {type: string, enum: [To do, In progress, Done]}
                    description: {type: [string, 'null'], maxLength: 1000}
                    amountCents: {type: integer, minimum: 0, maximum: 1000000000, default: 0}
                    stock: {type: integer, minimum: 0, maximum: 1000000000, default: 0}
              securitySchemes:
                Editor: {type: apiKey, in: header, name: X-Editor}
              requestBodies:
                Card:
                  required: true
                  content:
                    application/json:
                      schema: {$ref: '#/components/schemas/Card'}
            """.formatted(template.title,links),"""
            -- Shared by %s
            CREATE TABLE cards (
              id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
              title VARCHAR(200) NOT NULL,
              status VARCHAR(20) NOT NULL,
              description VARCHAR(1000),
              amount_cents INTEGER NOT NULL DEFAULT 0,
              stock INTEGER NOT NULL DEFAULT 0
            );
            """.formatted(links),tasks);
    }
}
