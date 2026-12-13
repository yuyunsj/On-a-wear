package com.onawear.store;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.stereotype.Component;

/** A small in-memory limiter intended for authentication endpoints. */
@Component
class RateLimiter {
    private static final int DEFAULT_MAX_KEYS = 10_000;
    private final Clock clock;
    private final int maxKeys;
    private final LinkedHashMap<String, ArrayDeque<Instant>> windows = new LinkedHashMap<>();

    RateLimiter() {
        this(Clock.systemUTC(), DEFAULT_MAX_KEYS);
    }

    RateLimiter(Clock clock) {
        this(clock, DEFAULT_MAX_KEYS);
    }

    RateLimiter(Clock clock, int maxKeys) {
        if (clock == null || maxKeys < 1) throw new IllegalArgumentException("Invalid rate limiter configuration");
        this.clock = clock;
        this.maxKeys = maxKeys;
    }

    synchronized boolean allow(String key, int limit, Duration window) {
        if (key == null || key.isBlank() || limit < 1 || window == null || window.isNegative() || window.isZero()) {
            throw new IllegalArgumentException("Invalid rate limiter request");
        }
        Instant now = clock.instant();
        evictExpired(now);
        ArrayDeque<Instant> attempts = windows.get(key);
        if (attempts == null) {
            while (windows.size() >= maxKeys) windows.remove(windows.keySet().iterator().next());
            attempts = new ArrayDeque<>();
            windows.put(key, attempts);
        }
        attempts.removeIf(expiry -> !expiry.isAfter(now));
        if (attempts.size() >= limit) return false;
        attempts.addLast(now.plus(window));
        return true;
    }

    synchronized int keyCount() {
        return windows.size();
    }

    private void evictExpired(Instant now) {
        Iterator<Map.Entry<String, ArrayDeque<Instant>>> iterator = windows.entrySet().iterator();
        while (iterator.hasNext()) {
            ArrayDeque<Instant> attempts = iterator.next().getValue();
            attempts.removeIf(expiry -> !expiry.isAfter(now));
            if (attempts.isEmpty()) iterator.remove();
        }
    }
}
