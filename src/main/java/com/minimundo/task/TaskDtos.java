package com.minimundo.task;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public final class TaskDtos {

    private TaskDtos() {
    }

    public record TaskRequest(
            @NotBlank(message = "Informe a descrição da tarefa.")
            @Size(max = 500, message = "A descrição deve ter no máximo 500 caracteres.")
            String description,
            @NotNull(message = "Informe o projeto da tarefa.")
            Long projectId,
            LocalDate startDate,
            LocalDate endDate,
            Long predecessorId,
            @NotNull(message = "Informe o status da tarefa.")
            TaskStatus status) {
    }

    public record TaskStatusRequest(@NotNull(message = "Informe o status da tarefa.") TaskStatus status) {
    }

    public record TaskResponse(
            Long id,
            String description,
            Long projectId,
            String projectName,
            LocalDate startDate,
            LocalDate endDate,
            Long predecessorId,
            String predecessorDescription,
            TaskStatus status) {
    }
}
