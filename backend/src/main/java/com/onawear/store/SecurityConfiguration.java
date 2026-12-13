package com.onawear.store;

import java.io.IOException;
import java.util.List;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

import static com.onawear.store.Models.*;

record StoreIdentity(String id, String role, int version) {
    static final String SESSION_KEY = StoreIdentity.class.getName();
}

@Configuration
class SecurityConfiguration {
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http, Store store) throws Exception {
        http.formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/admin/auth/login", "/api/admin/auth/mfa/verify").permitAll()
                        .requestMatchers("/api/products/*/reviews", "/api/products/*/reviews/summary").permitAll()
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/me/review-images", "/api/me/reviews/**",
                                "/api/me/orders/*/reviews", "/api/reviews/*/helpful").hasRole("CUSTOMER")
                        .requestMatchers("/api/me", "/api/me/**", "/api/checkouts/**", "/api/demo/**").hasRole("CUSTOMER")
                        .anyRequest().permitAll())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, failure) -> send(response, 401, "AUTH_REQUIRED"))
                        .accessDeniedHandler((request, response, failure) -> send(response, 403, "ACCESS_DENIED")))
                .addFilterBefore(new AccountSessionFilter(store), AnonymousAuthenticationFilter.class);
        return http.build();
    }

    private static void send(HttpServletResponse response, int status, String code) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"code\":\"" + code + "\"}");
    }

    private static class AccountSessionFilter extends OncePerRequestFilter {
        private final Store store;

        AccountSessionFilter(Store store) {
            this.store = store;
        }

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            HttpSession session = request.getSession(false);
            if (session != null && session.getAttribute(StoreIdentity.SESSION_KEY) instanceof StoreIdentity identity) {
                if (active(identity)) {
                    var authentication = UsernamePasswordAuthenticationToken.authenticated(identity.id(), null,
                            List.of(new SimpleGrantedAuthority("ROLE_" + identity.role())));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                    request.setAttribute(StoreIdentity.SESSION_KEY, identity);
                } else {
                    session.removeAttribute(StoreIdentity.SESSION_KEY);
                }
            }
            chain.doFilter(request, response);
        }

        private boolean active(StoreIdentity identity) {
            if (identity.role().equals("ADMIN")) {
                Admin admin = store.get(Admin.class, identity.id());
                return admin != null && admin.active && admin.sessionVersion == identity.version();
            }
            Customer customer = store.get(Customer.class, identity.id());
            return customer != null && customer.active && customer.sessionVersion == identity.version();
        }
    }
}
