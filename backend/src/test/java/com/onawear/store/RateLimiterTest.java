package com.onawear.store;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

class RateLimiterTest {
    private static final Instant START = Instant.parse("2026-01-01T00:00:00Z");

    @Test
    void allowsAttemptsWithinLimit() {
        RateLimiter limiter = new RateLimiter(Clock.fixed(START, ZoneOffset.UTC));

        assertTrue(limiter.allow("login", 3, Duration.ofMinutes(5)));
        assertTrue(limiter.allow("login", 3, Duration.ofMinutes(5)));
        assertTrue(limiter.allow("login", 3, Duration.ofMinutes(5)));
    }

    @Test
    void blocksAtLimit() {
        RateLimiter limiter = new RateLimiter(Clock.fixed(START, ZoneOffset.UTC));

        assertTrue(limiter.allow("login", 2, Duration.ofMinutes(5)));
        assertTrue(limiter.allow("login", 2, Duration.ofMinutes(5)));
        assertFalse(limiter.allow("login", 2, Duration.ofMinutes(5)));
    }

    @Test
    void resetsAfterWindowExpires() {
        MutableClock clock = new MutableClock(START);
        RateLimiter limiter = new RateLimiter(clock);

        assertTrue(limiter.allow("login", 1, Duration.ofMinutes(5)));
        assertFalse(limiter.allow("login", 1, Duration.ofMinutes(5)));
        clock.advance(Duration.ofMinutes(5));
        assertTrue(limiter.allow("login", 1, Duration.ofMinutes(5)));
    }

    @Test
    void isolatesMixedWindowsAcrossKeys() {
        MutableClock clock = new MutableClock(START);
        RateLimiter limiter = new RateLimiter(clock);

        assertTrue(limiter.allow("password-reset", 1, Duration.ofMinutes(10)));
        clock.advance(Duration.ofMinutes(6));
        assertTrue(limiter.allow("login", 1, Duration.ofMinutes(5)));

        assertFalse(limiter.allow("password-reset", 1, Duration.ofMinutes(10)));
    }

    @Test
    void enforcesMaximumKeyCount() {
        RateLimiter limiter = new RateLimiter(Clock.fixed(START, ZoneOffset.UTC), 2);

        assertTrue(limiter.allow("first", 1, Duration.ofMinutes(5)));
        assertTrue(limiter.allow("second", 1, Duration.ofMinutes(5)));
        assertTrue(limiter.allow("third", 1, Duration.ofMinutes(5)));
        assertTrue(limiter.allow("first", 1, Duration.ofMinutes(5)));
        assertTrue(limiter.keyCount() <= 2);
    }

    private static final class MutableClock extends Clock {
        private Instant current;

        private MutableClock(Instant current) {
            this.current = current;
        }

        private void advance(Duration duration) {
            current = current.plus(duration);
        }

        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current;
        }
    }
}
