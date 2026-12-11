package com.onawear.store;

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
        if (shippingFee < 0 || returnFee < 0 || returnDays < 1 || checkoutMinutes < 1 || resetMinutes < 1
                || recommendationDays < 1 || recommendationLimit < 1) {
            throw new IllegalArgumentException("Invalid store policy");
        }
    }
}
