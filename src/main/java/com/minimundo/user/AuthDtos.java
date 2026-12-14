package com.minimundo.user;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class AuthDtos {

    private AuthDtos() {
    }

    public record RegisterRequest(
            @NotBlank(message = "Informe o nome completo.")
            @Size(min = 3, max = 150, message = "O nome deve ter pelo menos 3 caracteres.")
            String name,
            @NotBlank(message = "Informe o e-mail.")
            @Email(message = "Informe um e-mail válido.")
            @Size(max = 180, message = "O e-mail deve ter no máximo 180 caracteres.")
            String email,
            @NotBlank(message = "Informe a senha.")
            @Size(min = 6, max = 100, message = "A senha deve ter pelo menos 6 caracteres.")
            String password) {
    }

    public record LoginRequest(
            @NotBlank(message = "Informe o e-mail.")
            @Email(message = "Informe um e-mail válido.")
            String email,
            @NotBlank(message = "Informe a senha.")
            String password) {
    }

    public record UserResponse(Long id, String name, String email) {

        public static UserResponse from(User user) {
            return new UserResponse(user.getId(), user.getName(), user.getEmail());
        }
    }

    public record TokenResponse(String token, Instant expiresAt, UserResponse user) {
    }
}
