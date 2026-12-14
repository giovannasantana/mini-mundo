package com.minimundo.project;

import com.minimundo.error.ApiException;
import com.minimundo.project.ProjectDtos.ProjectRequest;
import com.minimundo.project.ProjectDtos.ProjectResponse;
import com.minimundo.task.TaskRepository;
import com.minimundo.task.TaskStatus;
import com.minimundo.user.UserRepository;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProjectService {

    private final ProjectRepository projectRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;

    public ProjectService(ProjectRepository projectRepository, TaskRepository taskRepository, UserRepository userRepository) {
        this.projectRepository = projectRepository;
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<ProjectResponse> list(Long userId, String search, ProjectStatus status) {
        Specification<Project> specification = (root, query, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(builder.equal(root.get("owner").get("id"), userId));
            if (status != null) {
                predicates.add(builder.equal(root.get("status"), status));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase() + "%";
                predicates.add(builder.or(
                        builder.like(builder.lower(root.get("name")), pattern),
                        builder.like(builder.lower(builder.coalesce(root.<String>get("description"), "")), pattern)));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
        return projectRepository.findAll(specification, Sort.by(Sort.Direction.ASC, "name").and(Sort.by("id")))
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public ProjectResponse get(Long userId, Long projectId) {
        return toResponse(findOwned(userId, projectId));
    }

    @Transactional
    public ProjectResponse create(Long userId, ProjectRequest request) {
        String name = request.name().trim();
        if (projectRepository.existsByOwnerIdAndNameIgnoreCase(userId, name)) {
            throw ApiException.conflict("Já existe um projeto com este nome.");
        }
        Project project = new Project(userRepository.getReferenceById(userId));
        apply(project, request, name);
        return toResponse(projectRepository.save(project));
    }

    @Transactional
    public ProjectResponse update(Long userId, Long projectId, ProjectRequest request) {
        Project project = findOwned(userId, projectId);
        String name = request.name().trim();
        if (projectRepository.existsByOwnerIdAndNameIgnoreCaseAndIdNot(userId, name, projectId)) {
            throw ApiException.conflict("Já existe um projeto com este nome.");
        }
        apply(project, request, name);
        return toResponse(project);
    }

    @Transactional
    public void delete(Long userId, Long projectId) {
        Project project = findOwned(userId, projectId);
        if (taskRepository.countByProjectId(projectId) > 0) {
            throw ApiException.conflict("Não é possível excluir um projeto que possui tarefas. Exclua as tarefas primeiro.");
        }
        projectRepository.delete(project);
    }

    public Project findOwned(Long userId, Long projectId) {
        return projectRepository.findByIdAndOwnerId(projectId, userId)
                .orElseThrow(() -> ApiException.notFound("Projeto não encontrado."));
    }

    private void apply(Project project, ProjectRequest request, String name) {
        project.setName(name);
        String description = request.description() == null ? null : request.description().trim();
        project.setDescription(description == null || description.isEmpty() ? null : description);
        project.setStatus(request.status());
        project.setBudget(request.budget());
    }

    private ProjectResponse toResponse(Project project) {
        long total = taskRepository.countByProjectId(project.getId());
        long completed = taskRepository.countByProjectIdAndStatus(project.getId(), TaskStatus.COMPLETED);
        int progress = total == 0 ? 0 : (int) Math.round(completed * 100.0 / total);
        return new ProjectResponse(project.getId(), project.getName(), project.getDescription(), project.getStatus(),
                project.getBudget(), total, completed, progress, project.getCreatedAt());
    }
}
