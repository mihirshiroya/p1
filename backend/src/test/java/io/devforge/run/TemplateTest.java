package io.devforge.run;

import io.devforge.runner.Runner;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.yaml.snakeyaml.Yaml;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class TemplateTest {
    final JsonMapper json=JsonMapper.builder().build();
    final ModelGateway gateway=new ModelGateway(json,"","","",0);

    @ParameterizedTest
    @CsvSource({
        "Build a task board, BOARD, 3, status columns",
        "Track daily expenses, EXPENSE, 4, total spending",
        "Warehouse inventory with low-stock alerts, INVENTORY, 4, total units"
    })
    void carriesDomainThroughApprovalAndRunner(String brief,Template template,int count,String task) throws Exception {
        var initial=new Activity.Job("run","project","Sample",brief,"key",new Checkpoint());
        assertThat(new Product(gateway).execute(initial).status()).isEqualTo("SPEC_REVIEW");
        var data=json.readValue(json.writeValueAsBytes(initial.data()),Checkpoint.class);
        var job=new Activity.Job("run","project","Sample",brief,"next",data);
        var spec=data.specs.getLast();
        assertThat(spec.stories()).hasSize(count);
        assertThat(Template.current(data)).isEqualTo(template);
        data.decisions.add(new Checkpoint.Decision(spec.id(),true,spec.hash(),"","alex","now"));
        assertThat(new Architect(gateway).execute(job).status()).isEqualTo("DESIGN_REVIEW");
        var design=data.designs.getLast();
        assertThat(design.tasks().stream().anyMatch(t->t.title().contains(task))).isTrue();
        Map<String,Object> contract=new Yaml().load(design.openapi());
        assertThat(((Map<?,?>)contract.get("paths")).keySet().stream().map(Object::toString).toList())
            .contains("/cards","/cards/{id}","/summary");
        assertThat(design.schema()).contains("amount_cents","stock");
        data.decisions.add(new Checkpoint.Decision(design.id(),true,design.hash(),"","alex","now"));
        var runner=mock(Runner.class);
        new BuildAgents.QA(gateway).execute(job);
        new BuildAgents.Developer(runner,gateway).execute(job);
        verify(runner).execute(eq("run"),eq("project"),eq("Sample"),eq(brief),anyList(),eq(0),eq(template.defaults));
    }

    @Test void modelCannotSwitchTemplateAndLegacyCheckpointsKeepTheirBoard() {
        var fields=Template.INVENTORY.customize(Map.of("kind","expense","itemLabel","invoice","heading","Stores"));
        assertThat(fields).containsEntry("kind","inventory").containsEntry("itemLabel","stock item").containsEntry("heading","Stores");
        var legacy=new Checkpoint();
        legacy.specs.add(new Checkpoint.Spec("old",1,"hash","",List.of(),List.of()));
        var job=new Activity.Job("old","project","Sample","A new expense tracker","key",legacy);
        assertThat(Template.select(job)).isEqualTo(Template.BOARD);
    }
}
