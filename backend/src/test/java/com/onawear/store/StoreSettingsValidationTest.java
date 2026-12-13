package com.onawear.store;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

class StoreSettingsValidationTest {
    @Test
    void rejectsBlankPublicUrl() {
        assertThrows(IllegalArgumentException.class, () -> settings("  ", "sender@example.com", "/var/lib/images", 3000, 5000));
    }

    @Test
    void rejectsNonHttpPublicUrl() {
        assertThrows(IllegalArgumentException.class,
                () -> settings("ftp://example.com", "sender@example.com", "/var/lib/images", 3000, 5000));
        assertThrows(IllegalArgumentException.class,
                () -> settings("example.com", "sender@example.com", "/var/lib/images", 3000, 5000));
    }

    @Test
    void rejectsBlankMailFromAndImageDirectory() {
        assertThrows(IllegalArgumentException.class,
                () -> settings("https://example.com", "", "/var/lib/images", 3000, 5000));
        assertThrows(IllegalArgumentException.class,
                () -> settings("https://example.com", "sender@example.com", " ", 3000, 5000));
    }

    @Test
    void rejectsNegativeFees() {
        assertThrows(IllegalArgumentException.class,
                () -> settings("https://example.com", "sender@example.com", "/var/lib/images", -1, 5000));
        assertThrows(IllegalArgumentException.class,
                () -> settings("https://example.com", "sender@example.com", "/var/lib/images", 3000, -1));
    }

    @Test
    void acceptsValidConfiguration() {
        StoreSettings settings = assertDoesNotThrow(() -> settings(
                "https://example.com/store", "sender@example.com", "/var/lib/images", 3000, 5000));

        assertEquals("https://example.com/store", settings.publicUrl());
        assertEquals(3000, settings.shippingFee());
        assertEquals(5000, settings.returnFee());
    }

    private static StoreSettings settings(String publicUrl, String mailFrom, String imageDirectory,
            long shippingFee, long returnFee) {
        return new StoreSettings(publicUrl, mailFrom, "support@example.com", "09:00-18:00", imageDirectory,
                shippingFee, returnFee, 14, 30, 60, 30, 10, false);
    }
}
