package com.onawear.store;

import java.net.URI;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
@ConfigurationPropertiesScan
@EnableScheduling
public class StoreApplication {
    public static void main(String[] args) {
        SpringApplication.run(StoreApplication.class, args);
    }
}

@ConfigurationProperties("store")
record StoreSettings(
        String publicUrl, String mailFrom, String supportEmail, String supportHours, String imageDirectory,
        long shippingFee, long returnFee, int returnDays, int checkoutMinutes, int resetMinutes,
        int recommendationDays, int recommendationLimit, boolean demoPayment
) {
    StoreSettings {
        if (publicUrl == null || mailFrom == null || imageDirectory == null
                || publicUrl.isBlank() || mailFrom.isBlank() || imageDirectory.isBlank()) {
            throw new IllegalArgumentException("Store URL, mail sender, and image directory are required");
        }
        try {
            URI uri = URI.create(publicUrl.trim());
            if (!("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
                    || uri.getHost() == null || uri.getHost().isBlank()) {
                throw new IllegalArgumentException("store.public-url must be an http(s) URL");
            }
        } catch (IllegalArgumentException failure) {
            throw new IllegalArgumentException("store.public-url must be an http(s) URL", failure);
        }
        if (shippingFee < 0 || returnFee < 0 || returnDays < 1 || checkoutMinutes < 1 || resetMinutes < 1
                || recommendationDays < 1 || recommendationLimit < 1) {
            throw new IllegalArgumentException("Invalid store policy");
        }
    }
}
