package io.devforge.run;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.*;

class ModelGatewayTest {
    @Test void redactsSecretsAndFailsClosedOnUnsafeProviderSettings() {
        var data="Password=not-public Bearer exampletoken token: abc123 ghp_abcdefghijklm";
        assertThat(ModelGateway.redact(data)).isEqualTo("[redacted] [redacted] [redacted] [redacted]");
        var json=JsonMapper.builder().build();
        assertThatThrownBy(()->new ModelGateway(json,"http://localhost:1234","model","",10))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(()->new ModelGateway(json,"https://example.org","model","",0))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
