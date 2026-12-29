package io.devforge;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class DevForge {
    public static void main(String[] args) {
        SpringApplication.run(DevForge.class, args);
    }
}
