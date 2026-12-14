package com.minimundo.task;

import com.minimundo.error.ApiException;
import com.minimundo.project.Project;
import com.minimundo.project.ProjectService;
import com.minimundo.task.TaskDtos.TaskRequest;
import com.minimundo.task.TaskDtos.TaskResponse;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TaskService {

    private final TaskRepository taskRepository;
    private final ProjectService projectService;

    public TaskService(TaskRepository taskRepository, ProjectService projectService) {
        this.taskRepository = taskRepository;
        this.projectService = projectService;
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> list(Long userId, Long projectId, TaskStatus status, String search) {
        if (projectId != null) {
            projectService.findOwned(userId, projectId);
        }
        Specification<Task> specification = (root, query, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(builder.equal(root.get("project").get("owner").get("id"), userId));
            if (projectId != null) {
                predicates.add(builder.equal(root.get("project").get("id"), projectId));
            }
            if (status != null) {
                predicates.add(builder.equal(root.get("status"), status));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                predicates.add(builder.or(
                        builder.like(builder.lower(root.get("description")), pattern),
                        builder.like(builder.lower(root.get("project").get("name")), pattern)));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
        return taskRepository.findAll(specification, Sort.by("id")).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public TaskResponse get(Long userId, Long taskId) {
        return toResponse(findOwned(userId, taskId));
    }

    @Transactional
    public TaskResponse create(Long userId, TaskRequest request) {
        Project project = projectService.findOwned(userId, request.projectId());
        Task task = new Task(project);
        apply(userId, task, request);
        return toResponse(taskRepository.save(task));
    }

    @Transactional
    public TaskResponse update(Long userId, Long taskId, TaskRequest request) {
        Task task = findOwned(userId, taskId);
        if (!task.getProject().getId().equals(request.projectId())) {
            throw ApiException.badRequest("Não é possível mover a tarefa para outro projeto.");
        }
        apply(userId, task, request);
        return toResponse(task);
    }

    @Transactional
    public TaskResponse updateStatus(Long userId, Long taskId, TaskStatus status) {
        Task task = findOwned(userId, taskId);
        task.setStatus(status);
        return toResponse(task);
    }

    @Transactional
    public void delete(Long userId, Long taskId) {
        Task task = findOwned(userId, taskId);
        if (taskRepository.existsByPredecessorId(taskId)) {
            throw ApiException.conflict("Não é possível excluir uma tarefa que é predecessora de outra tarefa.");
        }
        taskRepository.delete(task);
    }

    private Task findOwned(Long userId, Long taskId) {
        return taskRepository.findByIdAndProjectOwnerId(taskId, userId)
                .orElseThrow(() -> ApiException.notFound("Tarefa não encontrada."));
    }

    private void apply(Long userId, Task task, TaskRequest request) {
        if (request.startDate() != null && request.endDate() != null && request.endDate().isBefore(request.startDate())) {
            throw ApiException.badRequest("A data de fim não pode ser anterior à data de início.");
        }
        task.setDescription(request.description().trim());
        task.setStartDate(request.startDate());
        task.setEndDate(request.endDate());
        task.setStatus(request.status());
        task.setPredecessor(resolvePredecessor(userId, task, request.predecessorId()));
    }

    private Task resolvePredecessor(Long userId, Task task, Long predecessorId) {
        if (predecessorId == null) {
            return null;
        }
        if (task.getId() != null && task.getId().equals(predecessorId)) {
            throw ApiException.badRequest("Uma tarefa não pode ser predecessora de si mesma.");
        }
        Task predecessor = findOwned(userId, predecessorId);
        if (!predecessor.getProject().getId().equals(task.getProject().getId())) {
            throw ApiException.badRequest("A tarefa predecessora deve pertencer ao mesmo projeto.");
        }
        if (task.getId() != null) {
            Task current = predecessor.getPredecessor();
            while (current != null) {
                if (current.getId().equals(task.getId())) {
                    throw ApiException.badRequest("A predecessora informada cria uma dependência circular.");
                }
                current = current.getPredecessor();
            }
        }
        return predecessor;
    }

    private TaskResponse toResponse(Task task) {
        Task predecessor = task.getPredecessor();
        return new TaskResponse(
                task.getId(),
                task.getDescription(),
                task.getProject().getId(),
                task.getProject().getName(),
                task.getStartDate(),
                task.getEndDate(),
                predecessor == null ? null : predecessor.getId(),
                predecessor == null ? null : predecessor.getDescription(),
                task.getStatus());
    }
}
