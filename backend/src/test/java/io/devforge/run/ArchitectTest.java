package io.devforge.run;

import java.util.*;
import org.junit.jupiter.api.Test;
import static io.devforge.run.Checkpoint.*;
import static org.assertj.core.api.Assertions.*;

class ArchitectTest {
    List<Story> stories=List.of(new Story("US-1","One",List.of("Ready")),new Story("US-2","Two",List.of("Done")));
    Task first=new Task("T-1","One","US-1",List.of("T-2"));
    void invalid(String message,Task... tasks) {
        var plan=new Architect.Plan("openapi: 3.1.0\npaths: {}","schema",List.of(tasks));
        assertThatThrownBy(()->Architect.validate(plan,stories)).isInstanceOf(Activity.Failure.class)
                .hasMessageContaining(message);
    }
    @Test void enforcesCompleteAndAcyclicPlan() {
        Architect.validate(Architect.offline(stories,"Feedback"),stories);
        invalid("missing",first,new Task("T-2","Two","US-2",List.of("T-8")));
        invalid("cycle",first,new Task("T-2","Two","US-2",List.of("T-1")));
        invalid("Every story",first);
        invalid("Invalid",first,first);
    }
}
