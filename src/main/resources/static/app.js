const TOKEN_KEY = "minimundo.token";
const USER_KEY = "minimundo.user";
const FLASH_KEY = "minimundo.flash";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const root = document.getElementById("app");
const toasts = document.getElementById("toasts");

const session = {
  get token() {
    return localStorage.getItem(TOKEN_KEY);
  },
  get user() {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  },
  save(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

class ApiError extends Error {
  constructor(status, message, fieldErrors) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors || {};
  }
}

async function api(path, { method = "GET", body, query } = {}) {
  const url = new URL(path, window.location.origin);
  Object.entries(query || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
  });
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (session.token) headers.Authorization = `Bearer ${session.token}`;

  let response;
  try {
    response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "Não foi possível conectar ao servidor.");
  }

  if (response.status === 204) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && session.token) {
      session.clear();
      navigate("/login");
    }
    throw new ApiError(response.status, payload.message || "Ocorreu um erro inesperado.", payload.fieldErrors);
  }
  return payload;
}

function h(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (value === undefined || value === null || value === false) return;
    if (key === "class") element.className = value;
    else if (key.startsWith("on")) element.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "value") element.value = value;
    else if (value === true) element.setAttribute(key, "");
    else element.setAttribute(key, value);
  });
  children.flat().forEach((child) => {
    if (child === null || child === undefined || child === false) return;
    element.append(child instanceof Node ? child : document.createTextNode(String(child)));
  });
  return element;
}

function toast(message, type = "info") {
  const element = h("div", { class: `toast ${type}` }, message);
  toasts.append(element);
  setTimeout(() => element.remove(), 4000);
}

function navigate(path) {
  if (window.location.hash === `#${path}`) {
    render();
  } else {
    window.location.hash = path;
  }
}

function formatMoney(value) {
  if (value === null || value === undefined) return "—";
  return Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDate(value) {
  if (!value) return "—";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

const PROJECT_STATUS = { ACTIVE: "Ativo", INACTIVE: "Inativo" };
const TASK_STATUS = { COMPLETED: "Concluída", PENDING: "Não concluída" };

function spinnerButton(button, loading) {
  button.disabled = loading;
  const existing = button.querySelector(".spinner");
  if (loading && !existing) button.prepend(h("span", { class: "spinner" }));
  if (!loading && existing) existing.remove();
}

function createField({ id, label, type = "text", value = "", validate, required = false, options, attrs = {} }) {
  const wrapper = h("div", { class: "field" });
  const control =
    type === "textarea"
      ? h("textarea", { id, name: id, ...attrs }, value)
      : type === "select"
        ? h("select", { id, name: id, ...attrs })
        : h("input", { id, name: id, type, value, ...attrs });
  if (type === "select") {
    options.forEach(([optionValue, optionLabel]) =>
      control.append(h("option", { value: optionValue, selected: String(optionValue) === String(value) }, optionLabel)),
    );
  }
  const error = h("div", { class: "error", role: "alert" });
  wrapper.append(h("label", { for: id }, label + (required ? " *" : "")), control, error);

  const field = {
    wrapper,
    control,
    get value() {
      return control.value;
    },
    check(showValid = true) {
      const message = validate ? validate(control.value) : "";
      error.textContent = message || "";
      wrapper.classList.toggle("invalid", Boolean(message));
      wrapper.classList.toggle("valid", !message && showValid && control.value !== "" && type !== "select");
      return !message;
    },
    setError(message) {
      error.textContent = message;
      wrapper.classList.add("invalid");
    },
  };
  if (validate) {
    control.addEventListener("input", () => field.check());
    control.addEventListener("blur", () => field.check());
  }
  return field;
}

function validateAll(fields) {
  return fields.map((field) => field.check()).every(Boolean);
}

function applyServerErrors(fields, error) {
  Object.entries(error.fieldErrors || {}).forEach(([name, message]) => {
    const field = fields.find((candidate) => candidate.control.name === name);
    if (field) field.setError(message);
  });
}

const rules = {
  email: (value) => (!value.trim() ? "Informe o e-mail." : EMAIL_PATTERN.test(value.trim()) ? "" : "Informe um e-mail válido."),
  loginPassword: (value) => (value ? "" : "Informe a senha."),
  name: (value) => (value.trim().length >= 3 ? "" : "O nome deve ter pelo menos 3 caracteres."),
  password: (value) => (value.length >= 6 ? "" : "A senha deve ter pelo menos 6 caracteres."),
};

function authLayout(title, subtitle, ...content) {
  return h(
    "div",
    { class: "auth-wrapper" },
    h(
      "div",
      { class: "auth-card" },
      h("div", { class: "brand" }, h("span", { class: "logo" }, "🌍"), "Mini Mundo"),
      h("h1", {}, title),
      h("p", { class: "subtitle" }, subtitle),
      ...content,
    ),
  );
}

function renderLogin() {
  const flash = sessionStorage.getItem(FLASH_KEY);
  sessionStorage.removeItem(FLASH_KEY);

  const email = createField({ id: "email", label: "E-mail", type: "email", validate: rules.email, required: true, attrs: { autocomplete: "email" } });
  const password = createField({ id: "password", label: "Senha", type: "password", validate: rules.loginPassword, required: true, attrs: { autocomplete: "current-password" } });
  const alertBox = h("div");
  const submit = h("button", { class: "btn block", type: "submit" }, "Entrar");

  const form = h("form", { novalidate: true, onSubmit: onSubmit }, alertBox, email.wrapper, password.wrapper, submit);

  async function onSubmit(event) {
    event.preventDefault();
    alertBox.replaceChildren();
    if (!validateAll([email, password])) return;
    spinnerButton(submit, true);
    try {
      const result = await api("/auth/login", { method: "POST", body: { email: email.value.trim(), password: password.value } });
      session.save(result.token, result.user);
      navigate("/projects");
    } catch (error) {
      alertBox.replaceChildren(h("div", { class: "alert error" }, error.message));
    } finally {
      spinnerButton(submit, false);
    }
  }

  const footer = h("div", { class: "auth-footer" }, "Ainda não tem conta? ", h("a", { href: "#/register" }, "Cadastrar-se"));
  const content = authLayout("Entrar", "Acesse seus projetos e tarefas.", flash ? h("div", { class: "alert success" }, flash) : null, form, footer);
  root.replaceChildren(content);
  email.control.focus();
}

function renderRegister() {
  const name = createField({ id: "name", label: "Nome completo", validate: rules.name, required: true, attrs: { autocomplete: "name" } });
  const email = createField({ id: "email", label: "E-mail", type: "email", validate: rules.email, required: true, attrs: { autocomplete: "email" } });
  const password = createField({ id: "password", label: "Senha", type: "password", validate: rules.password, required: true, attrs: { autocomplete: "new-password" } });
  const confirmation = createField({
    id: "confirmation",
    label: "Confirmar senha",
    type: "password",
    required: true,
    attrs: { autocomplete: "new-password" },
    validate: (value) => (value === password.value && value ? "" : "A confirmação deve ser igual à senha."),
  });
  password.control.addEventListener("input", () => confirmation.control.value && confirmation.check());

  const alertBox = h("div");
  const submit = h("button", { class: "btn block", type: "submit" }, "Cadastrar");
  const fields = [name, email, password, confirmation];
  const form = h("form", { novalidate: true, onSubmit: onSubmit }, alertBox, ...fields.map((field) => field.wrapper), submit);

  async function onSubmit(event) {
    event.preventDefault();
    alertBox.replaceChildren();
    if (!validateAll(fields)) return;
    spinnerButton(submit, true);
    try {
      await api("/auth/register", {
        method: "POST",
        body: { name: name.value.trim(), email: email.value.trim(), password: password.value },
      });
      sessionStorage.setItem(FLASH_KEY, "Cadastro realizado! Faça login para continuar.");
      navigate("/login");
    } catch (error) {
      applyServerErrors(fields, error);
      if (error.status === 409) email.setError(error.message);
      else alertBox.replaceChildren(h("div", { class: "alert error" }, error.message));
    } finally {
      spinnerButton(submit, false);
    }
  }

  const footer = h("div", { class: "auth-footer" }, "Já tem conta? ", h("a", { href: "#/login" }, "Entrar"));
  root.replaceChildren(authLayout("Criar conta", "Preencha os dados para se cadastrar.", form, footer));
  name.control.focus();
}

async function logout() {
  try {
    await api("/auth/logout", { method: "POST" });
  } catch {
    session.clear();
  }
  session.clear();
  navigate("/login");
}

function shell(activeTab, ...content) {
  const user = session.user;
  const nav = h(
    "nav",
    {},
    h("a", { href: "#/projects", class: activeTab === "projects" ? "active" : "" }, "Projetos"),
    h("a", { href: "#/tasks", class: activeTab === "tasks" ? "active" : "" }, "Tarefas"),
  );
  const topbar = h(
    "header",
    { class: "topbar" },
    h(
      "div",
      { class: "topbar-inner" },
      h("div", { class: "brand", style: "margin:0" }, h("span", { class: "logo" }, "🌍"), "Mini Mundo"),
      nav,
      h(
        "div",
        { class: "user-box" },
        h("span", { class: "user-name" }, user ? user.name : ""),
        h("button", { class: "btn secondary small", onClick: logout }, "Sair"),
      ),
    ),
  );
  const container = h("main", { class: "container" }, ...content);
  root.replaceChildren(topbar, container);
  return container;
}

function skeletons(count = 3) {
  return h("div", { class: "grid" }, Array.from({ length: count }, () => h("div", { class: "skeleton" })));
}

function emptyState(title, text, actionLabel, onAction) {
  return h("div", { class: "card empty" }, h("h3", {}, title), h("p", {}, text), actionLabel ? h("button", { class: "btn", onClick: onAction }, actionLabel) : null);
}

function debounce(callback, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => callback(...args), delay);
  };
}

function openDialog({ title, fields, submitLabel, onSubmit, extra }) {
  const dialog = h("dialog");
  const alertBox = h("div");
  const submit = h("button", { class: "btn", type: "submit" }, submitLabel);
  const cancel = h("button", { class: "btn secondary", type: "button", onClick: () => dialog.close() }, "Cancelar");
  const form = h(
    "form",
    { novalidate: true, onSubmit: handleSubmit },
    alertBox,
    ...fields.map((item) => (Array.isArray(item) ? h("div", { class: "row" }, item.map((field) => field.wrapper)) : item.wrapper)),
    extra || null,
    h("div", { class: "dialog-actions" }, cancel, submit),
  );
  dialog.append(h("div", { class: "dialog-body" }, h("h2", {}, title), form));
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();

  const flat = fields.flat();

  async function handleSubmit(event) {
    event.preventDefault();
    alertBox.replaceChildren();
    if (!validateAll(flat)) return;
    spinnerButton(submit, true);
    try {
      await onSubmit();
      dialog.close();
    } catch (error) {
      applyServerErrors(flat, error);
      alertBox.replaceChildren(h("div", { class: "alert error" }, error.message));
    } finally {
      spinnerButton(submit, false);
    }
  }
  return dialog;
}

function confirmDialog({ title, message, confirmLabel, onConfirm }) {
  const dialog = h("dialog");
  const alertBox = h("div");
  const confirm = h("button", { class: "btn danger", type: "button" }, confirmLabel);
  confirm.addEventListener("click", async () => {
    alertBox.replaceChildren();
    spinnerButton(confirm, true);
    try {
      await onConfirm();
      dialog.close();
    } catch (error) {
      alertBox.replaceChildren(h("div", { class: "alert error" }, error.message));
    } finally {
      spinnerButton(confirm, false);
    }
  });
  dialog.append(
    h(
      "div",
      { class: "dialog-body" },
      h("h2", {}, title),
      alertBox,
      h("p", {}, message),
      h("div", { class: "dialog-actions" }, h("button", { class: "btn secondary", onClick: () => dialog.close() }, "Cancelar"), confirm),
    ),
  );
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

function openProjectDialog(project, onSaved) {
  const name = createField({
    id: "name",
    label: "Nome do projeto",
    value: project?.name || "",
    required: true,
    validate: (value) => (value.trim() ? (value.length > 150 ? "O nome deve ter no máximo 150 caracteres." : "") : "Informe o nome do projeto."),
  });
  const description = createField({ id: "description", label: "Descrição", type: "textarea", value: project?.description || "" });
  const status = createField({
    id: "status",
    label: "Status",
    type: "select",
    value: project?.status || "ACTIVE",
    options: Object.entries(PROJECT_STATUS),
  });
  const budget = createField({
    id: "budget",
    label: "Orçamento disponível (R$)",
    type: "number",
    value: project?.budget ?? "",
    attrs: { min: "0", step: "0.01", inputmode: "decimal" },
    validate: (value) => (value === "" || Number(value) >= 0 ? "" : "O orçamento não pode ser negativo."),
  });

  openDialog({
    title: project ? "Editar projeto" : "Novo projeto",
    fields: [name, description, [status, budget]],
    submitLabel: "Salvar",
    onSubmit: async () => {
      const body = {
        name: name.value.trim(),
        description: description.value.trim() || null,
        status: status.value,
        budget: budget.value === "" ? null : Number(budget.value),
      };
      await api(project ? `/api/projects/${project.id}` : "/api/projects", { method: project ? "PUT" : "POST", body });
      toast(project ? "Projeto atualizado." : "Projeto criado.");
      onSaved();
    },
  });
}

function confirmDeleteProject(project, onDeleted) {
  confirmDialog({
    title: "Excluir projeto",
    message: `Deseja realmente excluir o projeto "${project.name}"? Esta ação não pode ser desfeita.`,
    confirmLabel: "Excluir",
    onConfirm: async () => {
      await api(`/api/projects/${project.id}`, { method: "DELETE" });
      toast("Projeto excluído.");
      onDeleted();
    },
  });
}

function progressBar(project) {
  return h(
    "div",
    {},
    h("div", { class: "progress-label" }, h("span", {}, `${project.completedTasks} de ${project.totalTasks} tarefas concluídas`), h("span", {}, `${project.progressPercent}%`)),
    h("div", { class: "progress" }, h("div", { style: `width:${project.progressPercent}%` })),
  );
}

function statusBadge(kind, status) {
  const label = kind === "project" ? PROJECT_STATUS[status] : TASK_STATUS[status];
  return h("span", { class: `badge ${status.toLowerCase()}` }, label);
}

function renderProjects() {
  const container = shell("projects");
  const search = h("input", { type: "search", placeholder: "Pesquisar por nome ou descrição", "aria-label": "Pesquisar projetos" });
  const status = h("select", { "aria-label": "Filtrar por status" }, h("option", { value: "" }, "Todos os status"), ...Object.entries(PROJECT_STATUS).map(([value, label]) => h("option", { value }, label)));
  const list = h("div");

  container.append(
    h(
      "div",
      { class: "page-header" },
      h("h1", {}, "Projetos"),
      h("button", { class: "btn", onClick: () => openProjectDialog(null, load) }, "+ Novo projeto"),
    ),
    h("div", { class: "toolbar" }, search, status),
    list,
  );

  async function load() {
    list.replaceChildren(skeletons());
    try {
      const projects = await api("/api/projects", { query: { search: search.value.trim(), status: status.value } });
      if (!projects.length) {
        const filtered = search.value.trim() || status.value;
        list.replaceChildren(
          filtered
            ? emptyState("Nenhum projeto encontrado", "Ajuste a pesquisa ou os filtros.")
            : emptyState("Você ainda não tem projetos", "Crie seu primeiro projeto para começar a organizar tarefas.", "+ Novo projeto", () => openProjectDialog(null, load)),
        );
        return;
      }
      list.replaceChildren(
        h(
          "div",
          { class: "grid" },
          projects.map((project) =>
            h(
              "article",
              { class: "card project-card" },
              h("div", { class: "meta" }, statusBadge("project", project.status), h("span", {}, `Orçamento: ${formatMoney(project.budget)}`)),
              h("h3", {}, h("a", { href: `#/projects/${project.id}` }, project.name)),
              h("p", {}, project.description || "Sem descrição."),
              progressBar(project),
              h(
                "div",
                { class: "card-actions" },
                h("a", { class: "btn small", href: `#/projects/${project.id}` }, "Abrir"),
                h("button", { class: "btn secondary small", onClick: () => openProjectDialog(project, load) }, "Editar"),
                h("button", { class: "btn secondary small", onClick: () => confirmDeleteProject(project, load) }, "Excluir"),
              ),
            ),
          ),
        ),
      );
    } catch (error) {
      list.replaceChildren(h("div", { class: "alert error" }, error.message, " ", h("button", { class: "btn small secondary", onClick: load }, "Tentar novamente")));
    }
  }

  search.addEventListener("input", debounce(load));
  status.addEventListener("change", load);
  load();
}

function taskTable(tasks, { showProject, onChange }) {
  const head = h("tr", {}, h("th", {}, ""), h("th", {}, "Descrição"), showProject ? h("th", {}, "Projeto") : null, h("th", {}, "Início"), h("th", {}, "Fim"), h("th", {}, "Predecessora"), h("th", {}, "Status"), h("th", {}, ""));
  const rows = tasks.map((task) => {
    const check = h("input", { class: "task-check", type: "checkbox", "aria-label": "Marcar como concluída", checked: task.status === "COMPLETED" });
    check.addEventListener("change", async () => {
      check.disabled = true;
      try {
        await api(`/api/tasks/${task.id}/status`, { method: "PATCH", body: { status: check.checked ? "COMPLETED" : "PENDING" } });
        onChange();
      } catch (error) {
        toast(error.message, "error");
        check.checked = !check.checked;
        check.disabled = false;
      }
    });
    return h(
      "tr",
      { class: task.status === "COMPLETED" ? "task-done" : "" },
      h("td", {}, check),
      h("td", {}, h("span", { class: "task-text" }, task.description)),
      showProject ? h("td", {}, h("a", { href: `#/projects/${task.projectId}` }, task.projectName)) : null,
      h("td", {}, formatDate(task.startDate)),
      h("td", {}, formatDate(task.endDate)),
      h("td", {}, task.predecessorDescription || "—"),
      h("td", {}, statusBadge("task", task.status)),
      h(
        "td",
        { class: "actions" },
        h("button", { class: "btn secondary small", onClick: () => openTaskDialog(task, task.projectId, onChange) }, "Editar"),
        h(
          "button",
          {
            class: "btn secondary small",
            onClick: () =>
              confirmDialog({
                title: "Excluir tarefa",
                message: `Deseja realmente excluir a tarefa "${task.description}"?`,
                confirmLabel: "Excluir",
                onConfirm: async () => {
                  await api(`/api/tasks/${task.id}`, { method: "DELETE" });
                  toast("Tarefa excluída.");
                  onChange();
                },
              }),
          },
          "Excluir",
        ),
      ),
    );
  });
  return h("div", { class: "table-wrapper" }, h("table", {}, h("thead", {}, head), h("tbody", {}, rows)));
}

async function openTaskDialog(task, projectId, onSaved) {
  let siblings = [];
  try {
    siblings = await api("/api/tasks", { query: { projectId } });
  } catch (error) {
    toast(error.message, "error");
    return;
  }
  const description = createField({
    id: "description",
    label: "Descrição da tarefa",
    value: task?.description || "",
    required: true,
    validate: (value) => (value.trim() ? (value.length > 500 ? "A descrição deve ter no máximo 500 caracteres." : "") : "Informe a descrição da tarefa."),
  });
  const startDate = createField({ id: "startDate", label: "Data de início", type: "date", value: task?.startDate || "" });
  const endDate = createField({
    id: "endDate",
    label: "Data de fim",
    type: "date",
    value: task?.endDate || "",
    validate: (value) => (value && startDate.value && value < startDate.value ? "A data de fim não pode ser anterior à data de início." : ""),
  });
  startDate.control.addEventListener("input", () => endDate.check(false));
  const predecessor = createField({
    id: "predecessorId",
    label: "Tarefa predecessora",
    type: "select",
    value: task?.predecessorId ?? "",
    options: [["", "Nenhuma"], ...siblings.filter((candidate) => candidate.id !== task?.id).map((candidate) => [candidate.id, candidate.description])],
  });
  const status = createField({ id: "status", label: "Status", type: "select", value: task?.status || "PENDING", options: Object.entries(TASK_STATUS) });

  openDialog({
    title: task ? "Editar tarefa" : "Nova tarefa",
    fields: [description, [startDate, endDate], predecessor, status],
    submitLabel: "Salvar",
    onSubmit: async () => {
      const body = {
        description: description.value.trim(),
        projectId: Number(projectId),
        startDate: startDate.value || null,
        endDate: endDate.value || null,
        predecessorId: predecessor.value ? Number(predecessor.value) : null,
        status: status.value,
      };
      await api(task ? `/api/tasks/${task.id}` : "/api/tasks", { method: task ? "PUT" : "POST", body });
      toast(task ? "Tarefa atualizada." : "Tarefa criada.");
      onSaved();
    },
  });
}

function renderProject(projectId) {
  const container = shell("projects");
  const header = h("div");
  const tasksBox = h("div");
  const search = h("input", { type: "search", placeholder: "Pesquisar tarefas por descrição", "aria-label": "Pesquisar tarefas" });
  const status = h("select", { "aria-label": "Filtrar por status" }, h("option", { value: "" }, "Todos os status"), ...Object.entries(TASK_STATUS).map(([value, label]) => h("option", { value }, label)));
  container.append(header, h("div", { class: "toolbar" }, search, status), tasksBox);

  let project = null;

  async function loadProject() {
    try {
      project = await api(`/api/projects/${projectId}`);
    } catch (error) {
      container.replaceChildren(emptyState("Projeto não encontrado", error.message, "Voltar aos projetos", () => navigate("/projects")));
      return false;
    }
    header.replaceChildren(
      h("div", { class: "breadcrumb" }, h("a", { href: "#/projects" }, "Projetos"), " / ", project.name),
      h(
        "div",
        { class: "page-header" },
        h("h1", {}, project.name),
        h(
          "div",
          { class: "card-actions" },
          h("button", { class: "btn secondary", onClick: () => openProjectDialog(project, refresh) }, "Editar projeto"),
          h("button", { class: "btn", onClick: () => openTaskDialog(null, project.id, refresh) }, "+ Nova tarefa"),
        ),
      ),
      h(
        "div",
        { class: "summary" },
        h("div", { class: "card" }, h("p", { style: "margin-top:0;color:var(--muted)" }, project.description || "Sem descrição."), progressBar(project)),
        h("div", { class: "card stat" }, h("span", { class: "meta" }, "Status"), statusBadge("project", project.status), h("span", { class: "meta", style: "margin-top:8px" }, "Orçamento"), h("strong", {}, formatMoney(project.budget))),
      ),
    );
    return true;
  }

  async function loadTasks() {
    tasksBox.replaceChildren(skeletons(2));
    try {
      const tasks = await api("/api/tasks", { query: { projectId, status: status.value, search: search.value.trim() } });
      if (!tasks.length) {
        const filtered = search.value.trim() || status.value;
        tasksBox.replaceChildren(
          filtered
            ? emptyState("Nenhuma tarefa encontrada", "Ajuste a pesquisa ou o filtro de status.")
            : emptyState("Nenhuma tarefa neste projeto", "Adicione tarefas para acompanhar o progresso.", "+ Nova tarefa", () => openTaskDialog(null, projectId, refresh)),
        );
        return;
      }
      tasksBox.replaceChildren(taskTable(tasks, { showProject: false, onChange: refresh }));
    } catch (error) {
      tasksBox.replaceChildren(h("div", { class: "alert error" }, error.message));
    }
  }

  async function refresh() {
    if (await loadProject()) await loadTasks();
  }

  search.addEventListener("input", debounce(loadTasks));
  status.addEventListener("change", loadTasks);
  refresh();
}

function renderAllTasks() {
  const container = shell("tasks");
  const search = h("input", { type: "search", placeholder: "Pesquisar por descrição ou projeto", "aria-label": "Pesquisar tarefas" });
  const project = h("select", { "aria-label": "Filtrar por projeto" }, h("option", { value: "" }, "Todos os projetos"));
  const status = h("select", { "aria-label": "Filtrar por status" }, h("option", { value: "" }, "Todos os status"), ...Object.entries(TASK_STATUS).map(([value, label]) => h("option", { value }, label)));
  const list = h("div");
  container.append(h("div", { class: "page-header" }, h("h1", {}, "Tarefas")), h("div", { class: "toolbar" }, search, project, status), list);

  api("/api/projects")
    .then((projects) => projects.forEach((item) => project.append(h("option", { value: item.id }, item.name))))
    .catch((error) => toast(error.message, "error"));

  async function load() {
    list.replaceChildren(skeletons(2));
    try {
      const tasks = await api("/api/tasks", { query: { projectId: project.value, status: status.value, search: search.value.trim() } });
      list.replaceChildren(
        tasks.length
          ? taskTable(tasks, { showProject: true, onChange: load })
          : emptyState("Nenhuma tarefa encontrada", "Crie tarefas dentro de um projeto ou ajuste os filtros."),
      );
    } catch (error) {
      list.replaceChildren(h("div", { class: "alert error" }, error.message));
    }
  }

  search.addEventListener("input", debounce(load));
  project.addEventListener("change", load);
  status.addEventListener("change", load);
  load();
}

function render() {
  document.querySelectorAll("dialog").forEach((dialog) => dialog.remove());
  const path = window.location.hash.replace(/^#/, "") || "/";
  const authenticated = Boolean(session.token);
  const publicRoute = path === "/login" || path === "/register";

  if (!authenticated && !publicRoute) return navigate("/login");
  if (authenticated && (publicRoute || path === "/")) return navigate("/projects");

  if (path === "/login") return renderLogin();
  if (path === "/register") return renderRegister();
  if (path === "/projects") return renderProjects();
  if (path === "/tasks") return renderAllTasks();
  const projectMatch = path.match(/^\/projects\/(\d+)$/);
  if (projectMatch) return renderProject(projectMatch[1]);
  return navigate("/projects");
}

window.addEventListener("hashchange", render);
render();
