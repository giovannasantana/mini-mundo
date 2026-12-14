package com.minimundo.project;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;

public final class ProjectDtos {

    private ProjectDtos() {
    }

    public record ProjectRequest(
            @NotBlank(message = "Informe o nome do projeto.")
            @Size(max = 150, message = "O nome deve ter no máximo 150 caracteres.")
            String name,
            @Size(max = 2000, message = "A descrição deve ter no máximo 2000 caracteres.")
            String description,
            @NotNull(message = "Informe o status do projeto.")
            ProjectStatus status,
            @DecimalMin(value = "0.00", message = "O orçamento não pode ser negativo.")
            @Digits(integer = 13, fraction = 2, message = "Orçamento inválido.")
            BigDecimal budget) {
    }

    public record ProjectResponse(
            Long id,
            String name,
            String description,
            ProjectStatus status,
            BigDecimal budget,
            long totalTasks,
            long completedTasks,
            int progressPercent,
            Instant createdAt) {
    }
}
