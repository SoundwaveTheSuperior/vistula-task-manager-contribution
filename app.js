const form = document.getElementById("task-form");
const titleInput = document.getElementById("task-title");
const descriptionInput = document.getElementById("task-description");
const submitButton = document.getElementById("task-submit");
const cancelButton = document.getElementById("cancel-edit");
const taskList = document.getElementById("task-list");
const statusMessage = document.getElementById("status-message");

let config;
let apiUrl;
let tasks = [];
let editingTaskId = null;

function showStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("error", isError);
}

async function apiRequest(path = "", options = {}) {
  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    headers: {
      apikey: config.supabasePublishableKey,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(details || `Request failed (${response.status})`);
  }

  if (response.status === 204) return null;
  return response.json();
}

async function loadTasks() {
  tasks = await apiRequest("?select=*&order=id.asc");
  renderTasks();
}

function renderTasks() {
  taskList.replaceChildren();

  if (tasks.length === 0) {
    const message = document.createElement("p");
    message.textContent = "No tasks yet. Add your first task above.";
    taskList.appendChild(message);
    return;
  }

  for (const task of tasks) {
    const item = document.createElement("article");
    item.className = "task-item";
    item.dataset.id = task.id;

    const title = document.createElement("h3");
    title.className = "task-title";
    title.textContent = task.title;

    const description = document.createElement("p");
    description.className = "task-description";
    description.textContent = task.description || "No description";

    const status = document.createElement("span");
    status.className = "task-status";
    status.textContent = task.completed ? "Completed" : "Incomplete";

    const buttons = document.createElement("div");
    buttons.className = "task-buttons";

    const toggleButton = document.createElement("button");
    toggleButton.className = "toggle-task";
    toggleButton.type = "button";
    toggleButton.textContent = task.completed ? "Mark incomplete" : "Mark complete";

    const editButton = document.createElement("button");
    editButton.className = "edit-task";
    editButton.type = "button";
    editButton.textContent = "Edit";

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-task";
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";

    buttons.append(toggleButton, editButton, deleteButton);
    item.append(title, description, status, buttons);
    taskList.appendChild(item);
  }
}

function resetForm() {
  form.reset();
  editingTaskId = null;
  submitButton.textContent = "Add Task";
  cancelButton.hidden = true;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const taskData = {
    title: titleInput.value.trim(),
    description: descriptionInput.value.trim() || null
  };

  if (!taskData.title) {
    showStatus("Please enter a task title.", true);
    return;
  }

  try {
    if (editingTaskId === null) {
      await apiRequest("", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(taskData)
      });
      resetForm();
      await loadTasks();
      showStatus("Task added.");
    } else {
      await apiRequest(`?id=eq.${encodeURIComponent(editingTaskId)}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(taskData)
      });
      resetForm();
      await loadTasks();
      showStatus("Task updated.");
    }
  } catch (error) {
    showStatus(`Could not save task: ${error.message}`, true);
  }
});

taskList.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  const item = button.closest(".task-item");
  const id = item.dataset.id;

  try {
    if (button.classList.contains("edit-task")) {
      const result = await apiRequest(
        `?id=eq.${encodeURIComponent(id)}&select=*`
      );
      const task = result[0];

      if (!task) throw new Error("Task not found.");

      titleInput.value = task.title;
      descriptionInput.value = task.description || "";
      editingTaskId = task.id;
      submitButton.textContent = "Save Changes";
      cancelButton.hidden = false;
      titleInput.focus();
      showStatus("Editing task.");
    } else if (button.classList.contains("toggle-task")) {
      const task = tasks.find((entry) => String(entry.id) === id);

      await apiRequest(`?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ completed: !task.completed })
      });

      await loadTasks();
      showStatus("Task status updated.");
    } else if (button.classList.contains("delete-task")) {
      await apiRequest(`?id=eq.${encodeURIComponent(id)}`, {
        method: "DELETE"
      });

      await loadTasks();
      showStatus("Task deleted.");
    }
  } catch (error) {
    showStatus(`Operation failed: ${error.message}`, true);
  }
});

cancelButton.addEventListener("click", () => {
  resetForm();
  showStatus("Edit cancelled.");
});

async function startApp() {
  try {
    showStatus("Loading tasks...");

    const configResponse = await fetch("./config.json");
    if (!configResponse.ok) {
      throw new Error("Could not load config.json.");
    }

    config = await configResponse.json();
    apiUrl = `${config.supabaseUrl.replace(/\/$/, "")}/rest/v1/${encodeURIComponent(config.tableName)}`;

    await loadTasks();
    showStatus("");
  } catch (error) {
    showStatus(`Could not start the app: ${error.message}`, true);
  }
}

startApp();
