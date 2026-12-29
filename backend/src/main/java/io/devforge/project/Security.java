package io.devforge.project;

import org.springframework.context.annotation.*;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.core.env.Environment;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.*;

@Configuration
class Security {
    @Bean
    SecurityFilterChain chain(HttpSecurity http, Environment env) throws Exception {
        boolean local = !env.matchesProfiles("oidc");
        if (local && !Set.of("localhost","127.0.0.1","::1").contains(env.getProperty("server.address","127.0.0.1")))
            throw new IllegalArgumentException("Local development identity requires a loopback bind");
        if (!local) http.oauth2Login(o -> o.defaultSuccessUrl("/",true));
        // Only same-origin JS can supply this header. Never enable credentialed cross-origin requests.
        http.csrf(c -> c.ignoringRequestMatchers("/api/**"))
            .authorizeHttpRequests(a -> a.requestMatchers("/actuator/health","/error","/api/v1/token/project").permitAll().anyRequest().authenticated())
            .exceptionHandling(e -> e.authenticationEntryPoint((req,res,ex) -> res.sendError(401)))
            .addFilterBefore(new OncePerRequestFilter() {
                @Override protected boolean shouldNotFilterAsyncDispatch() { return false; }
                @Override protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                        throws ServletException, IOException {
                    if (!List.of("GET","HEAD","OPTIONS").contains(req.getMethod()) &&
                        !"dashboard".equals(req.getHeader("X-DevForge"))) {
                        res.sendError(403); return;
                    }
                    if (req.getHeader("Authorization")!=null && !req.getRequestURI().equals("/api/v1/token/project")) {
                        res.sendError(403); return;
                    }
                    var ctx = SecurityContextHolder.getContext();
                    if (local && ctx.getAuthentication()==null)
                        ctx.setAuthentication(UsernamePasswordAuthenticationToken.authenticated("alex@devforge.local",null,List.of()));
                    chain.doFilter(req,res);
                }
            }, AnonymousAuthenticationFilter.class);
        return http.build();
    }
}
