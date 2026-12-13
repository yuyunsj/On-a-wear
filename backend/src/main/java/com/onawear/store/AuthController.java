package com.onawear.store;

import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

@RestController
@RequestMapping("/api")
class AuthController {
    private static final Pattern EMAIL = Pattern.compile("[^\\s@]+@[^\\s@]+\\.[^\\s@]+");
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String MFA = "adminMfa";
    private final Store store;
    private final CartService carts;
    private final StoreSettings settings;
    private final PasswordEncoder encoder;
    private final RateLimiter rateLimiter;
    private final String missingPasswordHash;

    AuthController(Store store, CartService carts, StoreSettings settings, PasswordEncoder encoder,
            RateLimiter rateLimiter) {
        this.store = store;
        this.carts = carts;
        this.settings = settings;
        this.encoder = encoder;
        this.rateLimiter = rateLimiter;
        this.missingPasswordHash = encoder.encode(newToken());
    }

    record Credentials(String email, String password, String redirect) {}
    record Registration(String email, String name, String password, String passwordConfirmation, boolean termsAccepted) {}
    record ResetRequest(String email) {}
    record Reset(String token, String password, String passwordConfirmation) {}
    record ProfileUpdate(String name, String phone) {}
    record Deactivation(String password) {}
    record Profile(String id, String email, String name, String phone) {}
    record LoginResult(Profile profile, String redirect, boolean cartReviewRequired) {}
    record MfaInput(String code) {}
    record MfaChallenge(String adminId, int sessionVersion, Instant expiresAt, int remainingTries) {}

    @GetMapping("/auth/csrf")
    CsrfToken csrf(CsrfToken token) {
        return token;
    }

    @PostMapping("/auth/signup")
    @ResponseStatus(HttpStatus.CREATED)
    Profile signup(@RequestBody Registration input, HttpServletRequest request) {
        if (identity(request) != null) throw conflict("ALREADY_AUTHENTICATED", "먼저 로그아웃해 주세요.");
        String email = email(input.email());
        String password = password(input.password(), input.passwordConfirmation());
        if (!input.termsAccepted()) throw invalid("TERMS_REQUIRED", "필수 약관에 동의해 주세요.");
        Customer customer = new Customer();
        customer.email = email;
        customer.name = required(input.name(), 80, "이름");
        customer.passwordHash = encoder.encode(password);
        customer.termsAcceptedAt = Instant.now();
        try {
            store.insert(customer);
        } catch (DuplicateKeyException failure) {
            throw conflict("EMAIL_IN_USE", "이미 등록된 이메일입니다.");
        }
        return profile(customer);
    }

    @PostMapping("/auth/login")
    LoginResult login(@RequestBody Credentials input, HttpServletRequest request) {
        String normalizedEmail = email(input.email());
        if (!rateLimiter.allow("login:" + request.getRemoteAddr() + ":" + normalizedEmail, 10, Duration.ofMinutes(5))) {
            throw tooManyRequests("요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.");
        }
        StoreIdentity current = identity(request);
        if (current != null && !current.role().equals("CUSTOMER")) throw unauthorized();
        Customer customer = store.first(Customer.class, Criteria.where("email").is(normalizedEmail));
        boolean valid = matches(input.password(), customer == null ? missingPasswordHash : customer.passwordHash);
        if (customer == null || !customer.active || !valid || (current != null && !current.id().equals(customer.id))) {
            throw unauthorized();
        }
        HttpSession session = request.getSession();
        String guestCart = (String) session.getAttribute(CartService.GUEST_CART);
        boolean merged = carts.merge(guestCart, customer.id);
        session.removeAttribute(CartService.GUEST_CART);
        authenticate(request, new StoreIdentity(customer.id, "CUSTOMER", customer.sessionVersion));
        String redirect = relativeRedirect(input.redirect());
        boolean ordering = redirect.equals("/checkout") || redirect.startsWith("/checkout/");
        return new LoginResult(profile(customer), ordering || merged ? "/cart" : redirect, ordering || merged);
    }

    @PostMapping({"/auth/logout", "/admin/auth/logout"})
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
    }

    @PostMapping("/auth/password-reset-requests")
    @ResponseStatus(HttpStatus.ACCEPTED)
    Map<String, String> requestReset(@RequestBody ResetRequest input, HttpServletRequest request) {
        String address = email(input.email());
        if (!rateLimiter.allow("reset:" + request.getRemoteAddr() + ":" + address, 5, Duration.ofMinutes(10))) {
            throw tooManyRequests("요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.");
        }
        String token = newToken();
        store.atomic(() -> {
            Customer customer = store.first(Customer.class, Criteria.where("email").is(address));
            if (customer == null || !customer.active) return null;
            ResetToken reset = new ResetToken();
            reset.customerId = customer.id;
            reset.sessionVersion = customer.sessionVersion;
            reset.tokenHash = digest(token);
            reset.expiresAt = Instant.now().plus(settings.resetMinutes(), ChronoUnit.MINUTES);
            store.insert(reset);
            String link = settings.publicUrl() + "/password/reset?token=" + token;
            store.email("reset:" + reset.id, reset.id, customer.email, "비밀번호 재설정",
                    "다음 링크에서 " + settings.resetMinutes() + "분 안에 비밀번호를 변경해 주세요.\n" + link);
            return null;
        });
        return Map.of("message", "이메일 수신 여부를 확인해 주세요.");
    }

    @PostMapping("/auth/password-resets")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reset(@RequestBody Reset input) {
        String hash = encoder.encode(password(input.password(), input.passwordConfirmation()));
        String tokenHash = digest(required(input.token(), 160, "재설정 링크"));
        store.atomic(() -> {
            ResetToken reset = store.first(ResetToken.class, Criteria.where("tokenHash").is(tokenHash));
            if (reset == null || reset.usedAt != null || !reset.expiresAt.isAfter(Instant.now())) {
                throw invalid("INVALID_RESET_LINK", "유효한 재설정 링크를 다시 요청해 주세요.");
            }
            Customer customer = store.get(Customer.class, reset.customerId);
            if (customer == null || !customer.active || customer.sessionVersion != reset.sessionVersion) {
                throw invalid("INVALID_RESET_LINK", "유효한 재설정 링크를 다시 요청해 주세요.");
            }
            customer.passwordHash = hash;
            customer.sessionVersion++;
            reset.usedAt = Instant.now();
            store.save(customer);
            store.save(reset);
            return null;
        });
    }

    @GetMapping("/me")
    Profile me(HttpServletRequest request) {
        return profile(store.require(Customer.class, actor(request)));
    }

    @PatchMapping("/me")
    Profile update(@RequestBody ProfileUpdate input, HttpServletRequest request) {
        StoreIdentity identity = identity(request);
        String name = required(input.name(), 80, "이름");
        String phone = optional(input.phone(), 30, "연락처");
        return store.atomic(() -> {
            Customer customer = store.require(Customer.class, identity.id());
            if (!customer.active || customer.sessionVersion != identity.version()) throw unauthorized();
            customer.name = name;
            customer.phone = phone;
            return profile(store.save(customer));
        });
    }

    @DeleteMapping("/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deactivate(@RequestBody Deactivation input, HttpServletRequest request) {
        StoreIdentity identity = identity(request);
        store.atomic(() -> {
            Customer customer = store.require(Customer.class, identity.id());
            if (!customer.active || customer.sessionVersion != identity.version()
                    || !matches(input.password(), customer.passwordHash)) throw unauthorized();
            if (hasUnfinishedActivity(customer.id)) {
                throw conflict("ACCOUNT_WITHDRAWAL_BLOCKED", "진행 중인 주문이나 처리가 끝난 뒤 탈퇴해 주세요.");
            }
            customer.active = false;
            customer.sessionVersion++;
            store.save(customer);
            store.mongo.remove(Query.query(Criteria.where("customerId").is(customer.id)), RestockAlert.class);
            return null;
        });
        logout(request);
    }

    private boolean hasUnfinishedActivity(String customerId) {
        return store.mongo.exists(Query.query(Criteria.where("customerId").is(customerId)
                .and("status").in("PAID", "PREPARING", "SHIPPED")), Order.class)
                || store.mongo.exists(Query.query(Criteria.where("customerId").is(customerId)
                        .and("status").is("PENDING")), Payment.class)
                || store.mongo.exists(Query.query(Criteria.where("customerId").is(customerId)
                        .and("status").nin("COMPLETED", "REJECTED")), OrderRequest.class);
    }

    @PostMapping("/admin/auth/login")
    @ResponseStatus(HttpStatus.ACCEPTED)
    Map<String, Boolean> adminLogin(@RequestBody Credentials input, HttpServletRequest request) {
        String normalizedEmail = email(input.email());
        if (!rateLimiter.allow("admin-login:" + request.getRemoteAddr() + ":" + normalizedEmail, 10, Duration.ofMinutes(5))) {
            throw tooManyRequests("요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.");
        }
        HttpSession session = request.getSession();
        session.removeAttribute(MFA);
        Admin admin = store.first(Admin.class, Criteria.where("email").is(normalizedEmail));
        boolean valid = matches(input.password(), admin == null ? missingPasswordHash : admin.passwordHash);
        if (admin == null || !admin.active || !valid) {
            auditAdminFailure(request, admin == null ? normalizedEmail : admin.id, "LOGIN_FAILED");
            throw unauthorized();
        }
        request.changeSessionId();
        session.setAttribute(MFA, new MfaChallenge(admin.id, admin.sessionVersion, Instant.now().plusSeconds(180), 5));
        return Map.of("mfaRequired", true);
    }

    @PostMapping("/admin/auth/mfa/verify")
    Map<String, String> verify(@RequestBody MfaInput input, HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        MfaChallenge challenge = session != null && session.getAttribute(MFA) instanceof MfaChallenge value ? value : null;
        String adminId = challenge == null ? request.getRequestedSessionId() : challenge.adminId();
        if (!rateLimiter.allow("admin-mfa:" + request.getRemoteAddr() + ":" + adminId, 10, Duration.ofMinutes(5))) {
            throw tooManyRequests("요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.");
        }
        if (challenge == null || challenge.remainingTries() < 1 || !challenge.expiresAt().isAfter(Instant.now())) {
            auditAdminFailure(request, adminId, "MFA_FAILED");
            throw unauthorized();
        }
        session.setAttribute(MFA, new MfaChallenge(challenge.adminId(), challenge.sessionVersion(), challenge.expiresAt(),
                challenge.remainingTries() - 1));
        Admin admin;
        try {
            admin = store.atomic(() -> {
                Admin account = store.require(Admin.class, challenge.adminId());
                if (!account.active || account.sessionVersion != challenge.sessionVersion()) throw unauthorized();
                long step = Totp.verify(account.totpSecret, input.code(), Instant.now().getEpochSecond());
                if (step < 0 || account.lastTotpStep >= step) throw unauthorized();
                account.lastTotpStep = step;
                return store.save(account);
            });
        } catch (ApiFailure failure) {
            auditAdminFailure(request, challenge.adminId(), "MFA_FAILED");
            throw failure;
        }
        session.removeAttribute(MFA);
        authenticate(request, new StoreIdentity(admin.id, "ADMIN", admin.sessionVersion));
        return Map.of("redirect", "/admin/orders");
    }

    private void auditAdminFailure(HttpServletRequest request, String subject, String reason) {
        store.audit("ADMIN_AUTH", subject == null ? "unknown" : subject,
                request.getRemoteAddr(), null, null, reason, "");
    }

    private boolean matches(String raw, String hash) {
        return raw != null && raw.getBytes(StandardCharsets.UTF_8).length <= 72 && encoder.matches(raw, hash);
    }

    private static void authenticate(HttpServletRequest request, StoreIdentity identity) {
        request.getSession().setAttribute(StoreIdentity.SESSION_KEY, identity);
        request.changeSessionId();
    }

    static StoreIdentity identity(HttpServletRequest request) {
        return (StoreIdentity) request.getAttribute(StoreIdentity.SESSION_KEY);
    }

    static String actor(HttpServletRequest request) {
        StoreIdentity identity = identity(request);
        if (identity == null) throw unauthorized();
        return identity.id();
    }

    static String email(String raw) {
        String email = required(raw, 254, "이메일").toLowerCase(Locale.ROOT);
        if (!EMAIL.matcher(email).matches()) throw invalid("INVALID_EMAIL", "이메일 형식을 확인해 주세요.");
        return email;
    }

    static String password(String raw, String confirmation) {
        if (raw == null || raw.length() < 10 || raw.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw invalid("INVALID_PASSWORD", "비밀번호는 10자 이상, 72바이트 이하여야 합니다.");
        }
        if (!raw.equals(confirmation)) throw invalid("PASSWORD_MISMATCH", "비밀번호 확인값이 일치하지 않습니다.");
        return raw;
    }

    private static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String digest(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException failure) {
            throw new IllegalStateException(failure);
        }
    }

    private static Profile profile(Customer customer) {
        return new Profile(customer.id, customer.email, customer.name, customer.phone);
    }

    private static String relativeRedirect(String raw) {
        if (raw == null || raw.contains("\\")) return "/";
        try {
            URI uri = URI.create(raw);
            String path = uri.getPath();
            if (uri.isAbsolute() || uri.getRawAuthority() != null || path == null || !path.startsWith("/")
                    || path.startsWith("//") || path.contains("\\") || path.chars().anyMatch(Character::isISOControl)) return "/";
            return raw;
        } catch (IllegalArgumentException failure) {
            return "/";
        }
    }
}

@Configuration
class AdminBootstrap {
    @Bean
    ApplicationRunner initialAdmin(Store store, PasswordEncoder encoder,
            @Value("${store.admin-email:}") String email,
            @Value("${store.admin-password:}") String password,
            @Value("${store.admin-totp-secret:}") String secret) {
        return args -> {
            if (email.isBlank() && password.isBlank() && secret.isBlank()) return;
            String normalized = AuthController.email(email);
            AuthController.password(password, password);
            Totp.key(secret);
            if (store.first(Admin.class, Criteria.where("email").is(normalized)) == null) {
                Admin account = new Admin();
                account.email = normalized;
                account.passwordHash = encoder.encode(password);
                account.totpSecret = secret;
                try {
                    store.insert(account);
                } catch (DuplicateKeyException alreadyCreated) {
                    // Another service instance initialized the same account.
                }
            }
        };
    }
}

final class Totp {
    private static final String BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

    private Totp() {}

    static byte[] key(String secret) {
        String normalized = secret.trim().replaceFirst("=+$", "").toUpperCase(Locale.ROOT);
        if (!normalized.matches("[A-Z2-7]{26,104}")) throw new IllegalArgumentException("Invalid administrator TOTP key");
        ByteBuffer decoded = ByteBuffer.allocate(normalized.length() * 5 / 8);
        int register = 0;
        int bits = 0;
        for (char symbol : normalized.toCharArray()) {
            register = (register << 5) | BASE32.indexOf(symbol);
            bits += 5;
            if (bits >= 8) {
                bits -= 8;
                decoded.put((byte) (register >> bits));
            }
        }
        return decoded.array();
    }

    static long verify(String secret, String code, long epochSecond) {
        if (code == null || !code.matches("[0-9]{6}")) return -1;
        try {
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(key(secret), "HmacSHA1"));
            long now = epochSecond / 30;
            for (long step = now - 1; step <= now + 1; step++) {
                byte[] hash = mac.doFinal(ByteBuffer.allocate(8).putLong(step).array());
                int offset = hash[hash.length - 1] & 0x0f;
                int value = (ByteBuffer.wrap(hash, offset, 4).getInt() & 0x7fffffff) % 1_000_000;
                String expected = String.format(Locale.ROOT, "%06d", value);
                if (MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII),
                        code.getBytes(StandardCharsets.US_ASCII))) return step;
            }
            return -1;
        } catch (GeneralSecurityException failure) {
            throw new IllegalStateException(failure);
        }
    }
}
