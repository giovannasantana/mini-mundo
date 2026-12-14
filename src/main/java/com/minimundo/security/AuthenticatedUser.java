package com.minimundo.security;

public record AuthenticatedUser(Long id, String email, String tokenId) {
}
