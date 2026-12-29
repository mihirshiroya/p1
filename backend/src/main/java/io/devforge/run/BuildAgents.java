package io.devforge.run;

import io.devforge.runner.Runner;
import java.util.*;
import org.springframework.stereotype.Component;

/** Only the acceptance manifest and approved stories cross the trust boundary.
 * The runner commits test files first and independently enforces its path policy.
 */
final class BuildAgents {
    private BuildAgents() {}

    @Component
    static final class QA implements Activity {
        private final ModelGateway gateway;
        QA(ModelGateway gateway) { this.gateway=gateway; }
        public String name() { return "QA"; }

        public Next execute(Job job) {
            var data=job.data();
            if (data.evidence==null) {
                for (var story:data.specs.getLast().stories())
                    data.lockedTests.put(story.id(),gateway.hash(story));
                return new Next("Developer","BUILDING",data.lockedTests.size()+" acceptance manifests locked for "+Template.current(data).title+".");
            }
            if (!Boolean.TRUE.equals(data.evidence.get("passed")) && Boolean.TRUE.equals(data.evidence.get("repairable"))) {
                if (data.repairs>=3) {
                    data.evidence.put("reason","Three repair attempts failed. Download the archive and follow its setup guide to reproduce.");
                    return new Next(name(),"FAILED",data.evidence.get("reason").toString());
                }
                data.repairs++;
                return new Next("Developer","BUILDING","Verification failed. Starting repair "+data.repairs+" of 3.");
            }
            return new Next("Reviewer","REVIEWING","Checking the test reports, dependency policy and release signature.");
        }
    }

    @Component
    static final class Developer implements Activity {
        private final Runner runner;
        private final ModelGateway gateway;
        Developer(Runner runner,ModelGateway gateway) { this.runner=runner; this.gateway=gateway; }
        public String name() { return "Developer"; }
        public long cost() { return gateway.remote()?gateway.cost():0; }
        public String model() { return gateway.model()+" / developer-v1"; }

        record Board(String heading,String itemLabel,String subtitle,String accent,String sampleCard,String descriptionLabel) {
            Map<String,String> fields() {
                var values=Map.of("heading",heading,"itemLabel",itemLabel,"subtitle",subtitle,
                        "accent",accent,"sampleCard",sampleCard,"descriptionLabel",descriptionLabel);
                if (values.values().stream().anyMatch(v -> v.length()>80) || !accent.matches("#[a-fA-F0-9]{6}"))
                    throw new Failure("Invalid board customization.");
                return values;
            }
        }

        private Map<String,String> customize(Job job) {
            var data=job.data();
            var template=Template.current(data);
            if (!gateway.remote()) return template.defaults;
            var input=Map.of("name",job.name(),"kind",template.title,"template",runner.template(),"spec",data.specs.getLast(),
                "design",data.designs.getLast(),"attempt",data.repairs,
                "previous",data.evidence==null?Map.of():data.evidence.getOrDefault("fields",Map.of()),
                "verification",data.evidence==null?List.of():data.evidence.getOrDefault("logs",List.of()));
            var output=gateway.generate(job,"""
                Set the project board template fields to match the approved scope. Use plain strings only.
                heading and sampleCard max 60 characters, itemLabel and descriptionLabel max 16 characters,
                subtitle max 80 characters and accent must be a hex color #rrggbb. Use an empty string
                for unused fields. On a repair attempt correct issues identified by verification.
                """,input,Board.class,()->null);
            return template.customize(output.fields());
        }

        public Next execute(Job job) throws Exception {
            var data=job.data();
            var stories=data.specs.getLast().stories();
            if (data.lockedTests.size()!=stories.size()
                    || stories.stream().anyMatch(s->!gateway.hash(s).equals(data.lockedTests.get(s.id()))))
                throw new Failure("The acceptance manifest changed after QA locked it.");
            var scope=stories.stream().map(s->Map.<String,Object>of("id",s.id(),"title",s.title(),"criteria",s.criteria())).toList();
            Map<String,String> fields;
            try {
                fields=customize(job);
                data.modelRetries=0;
            } catch (ModelGateway.TransientError transientError) {
                if (++data.modelRetries>2) throw new Failure("Provider unavailable after three requests.");
                return new Next(name(),"BUILDING","Retrying customization with a fresh reservation.");
            }
            var result=runner.execute(job.runId(),job.projectId(),job.name(),job.brief(),scope,data.repairs,fields);
            var evidence=new LinkedHashMap<>(result);
            evidence.put("fields",fields);
            evidence.put("healthy",false);
            evidence.put("url","");
            evidence.put("links",List.of());
            data.evidence=evidence;
            var messages=result.get("logs") instanceof List<?> logs
                    ? logs.stream().limit(200).map(Object::toString).map(ModelGateway::redact).toList()
                    : List.<String>of();
            evidence.put("logs",messages);
            return new Next("QA","VERIFYING","Inspecting the runner results.",messages);
        }
    }
}
