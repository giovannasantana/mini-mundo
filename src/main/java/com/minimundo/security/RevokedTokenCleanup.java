package com.minimundo.security;

import java.time.Instant;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class RevokedTokenCleanup {

    private final RevokedTokenRepository repository;

    public RevokedTokenCleanup(RevokedTokenRepository repository) {
        this.repository = repository;
    }

    @Scheduled(fixedDelay = 3_600_000L, initialDelay = 60_000L)
    @Transactional
    public void removeExpired() {
        repository.deleteExpired(Instant.now());
    }
}
