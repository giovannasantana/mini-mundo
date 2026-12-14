package com.minimundo.user;

import com.minimundo.error.ApiException;
import com.minimundo.security.AuthenticatedUser;
import com.minimundo.security.JwtService;
import com.minimundo.security.RevokedToken;
import com.minimundo.security.RevokedTokenRepository;
import com.minimundo.user.AuthDtos.LoginRequest;
import com.minimundo.user.AuthDtos.RegisterRequest;
import com.minimundo.user.AuthDtos.TokenResponse;
import com.minimundo.user.AuthDtos.UserResponse;
import java.time.Instant;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private static final String INVALID_CREDENTIALS = "E-mail ou senha incorretos.";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RevokedTokenRepository revokedTokenRepository;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtService jwtService,
                       RevokedTokenRepository revokedTokenRepository) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.revokedTokenRepository = revokedTokenRepository;
    }

    @Transactional
    public UserResponse register(RegisterRequest request) {
        String email = normalizeEmail(request.email());
        if (userRepository.existsByEmail(email)) {
            throw ApiException.conflict("E-mail já cadastrado.");
        }
        User user = new User(request.name().trim(), email, passwordEncoder.encode(request.password()));
        try {
            return UserResponse.from(userRepository.saveAndFlush(user));
        } catch (DataIntegrityViolationException exception) {
            throw ApiException.conflict("E-mail já cadastrado.");
        }
    }

    @Transactional(readOnly = true)
    public TokenResponse login(LoginRequest request) {
        User user = userRepository.findByEmail(normalizeEmail(request.email()))
                .filter(candidate -> passwordEncoder.matches(request.password(), candidate.getPasswordHash()))
                .orElseThrow(() -> ApiException.unauthorized(INVALID_CREDENTIALS));
        JwtService.IssuedToken issued = jwtService.issue(user);
        return new TokenResponse(issued.value(), issued.expiresAt(), UserResponse.from(user));
    }

    @Transactional
    public void logout(AuthenticatedUser principal, Instant expiresAt) {
        revokedTokenRepository.save(new RevokedToken(principal.tokenId(), expiresAt));
    }

    @Transactional(readOnly = true)
    public UserResponse currentUser(AuthenticatedUser principal) {
        return userRepository.findById(principal.id())
                .map(UserResponse::from)
                .orElseThrow(() -> ApiException.unauthorized("Sessão inválida."));
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
