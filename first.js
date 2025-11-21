// ==================== APPLICATION STATE ====================
// All tasks stored in localStorage for persistence
let allTasks = [];

// Current UI state
let currentFilter = 'all';
let currentSort = 'recent';
let searchQuery = '';
let editingTaskId = null;
let draggedTaskId = null;
let notificationsEnabled = false;

// Pomodoro timer state
let pomodoroMinutes = 25;
let pomodoroSeconds = 0;
let pomodoroInterval = null;
let pomodoroRunning = false;

// ==================== LOCALSTORAGE FUNCTIONS ====================

// Load tasks from localStorage
function loadTasksFromStorage() {
  const stored = localStorage.getItem('studentTasks');
  if (stored) {
    try {
      allTasks = JSON.parse(stored);
    } catch (e) {
      console.error('Error parsing tasks from localStorage:', e);
      allTasks = [];
    }
  }
}

// Save tasks to localStorage
function saveTasksToStorage() {
  try {
    localStorage.setItem('studentTasks', JSON.stringify(allTasks));
  } catch (e) {
    console.error('Error saving tasks to localStorage:', e);
    showNotification('Failed to save tasks. Storage may be full.', 'error');
  }
}

// ==================== INITIALIZATION ====================
async function init() {
  // Load tasks from localStorage
  loadTasksFromStorage();
  
  // Load theme preference
  loadTheme();
  
  // Request notification permission
  requestNotificationPermission();
  
  // Set up event listeners
  setupEventListeners();
  
  // Render initial UI
  renderTasks();
  updateStats();
  
  // Check for upcoming deadlines
  checkDeadlineReminders();
  
  // Set up periodic deadline checks (every minute)
  setInterval(checkDeadlineReminders, 60000);
}

// ==================== EVENT LISTENERS ====================
function setupEventListeners() {
  // Add task button
  document.getElementById('addTaskBtn').addEventListener('click', handleAddTask);
  
  // Search input
  document.getElementById('searchInput').addEventListener('input', handleSearch);
  
  // Filter buttons
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', handleFilterClick);
  });
  
  // Sort buttons
  document.querySelectorAll('.sort-btn').forEach(btn => {
    btn.addEventListener('click', handleSortClick);
  });
  
  // Theme toggle
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);
  
  // Export buttons
  document.getElementById('exportTxtBtn').addEventListener('click', exportAsTxt);
  document.getElementById('exportJsonBtn').addEventListener('click', exportAsJson);
  
  // Pomodoro timer controls
  document.getElementById('timerStart').addEventListener('click', startPomodoro);
  document.getElementById('timerPause').addEventListener('click', pausePomodoro);
  document.getElementById('timerReset').addEventListener('click', resetPomodoro);
  
  // Edit modal controls
  document.getElementById('closeEditModal').addEventListener('click', closeEditModal);
  document.getElementById('cancelEdit').addEventListener('click', closeEditModal);
  document.getElementById('saveEdit').addEventListener('click', handleSaveEdit);
  
  // Close modal when clicking outside
  document.getElementById('editModal').addEventListener('click', (e) => {
    if (e.target.id === 'editModal') {
      closeEditModal();
    }
  });
  
  // Enter key to add task
  document.getElementById('taskTitle').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      handleAddTask(e);
    }
  });
}

// ==================== TASK MANAGEMENT FUNCTIONS ====================

// Add new task
function handleAddTask(e) {
  e.preventDefault();
  
  // Get form values
  const title = document.getElementById('taskTitle').value.trim();
  const category = document.getElementById('taskCategory').value;
  const priority = document.getElementById('taskPriority').value;
  const deadline = document.getElementById('taskDeadline').value;
  const notes = document.getElementById('taskNotes').value.trim();
  
  // Validate required fields
  if (!title || !category || !priority || !deadline) {
    showNotification('Please fill in all required fields', 'error');
    return;
  }
  
  // Create new task object
  const newTask = {
    id: generateId(),
    title,
    category,
    priority,
    deadline: new Date(deadline).toISOString(),
    notes,
    completed: false,
    createdAt: new Date().toISOString(),
    order: allTasks.length
  };
  
  // Add to tasks array
  allTasks.push(newTask);
  
  // Save to localStorage
  saveTasksToStorage();
  
  // Clear form
  document.getElementById('taskTitle').value = '';
  document.getElementById('taskNotes').value = '';
  document.getElementById('taskDeadline').value = '';
  
  // Update UI
  renderTasks();
  updateStats();
  
  showNotification('Task added successfully! ✅', 'success');
  
  // Schedule notification for deadline
  scheduleNotification(newTask);
}

// Toggle task completion
function toggleTaskComplete(taskId) {
  const task = allTasks.find(t => t.id === taskId);
  if (task) {
    task.completed = !task.completed;
    saveTasksToStorage();
    renderTasks();
    updateStats();
    
    if (task.completed) {
      showNotification('Task completed! 🎉', 'success');
    }
  }
}

// Open edit modal
function openEditModal(taskId) {
  const task = allTasks.find(t => t.id === taskId);
  if (!task) return;
  
  editingTaskId = taskId;
  
  // Populate form with task data
  document.getElementById('editTaskTitle').value = task.title;
  document.getElementById('editTaskCategory').value = task.category;
  document.getElementById('editTaskPriority').value = task.priority;
  
  // Format deadline for datetime-local input
  const deadlineDate = new Date(task.deadline);
  const formattedDeadline = deadlineDate.toISOString().slice(0, 16);
  document.getElementById('editTaskDeadline').value = formattedDeadline;
  
  document.getElementById('editTaskNotes').value = task.notes || '';
  
  // Show modal
  document.getElementById('editModal').classList.add('active');
}

// Close edit modal
function closeEditModal() {
  document.getElementById('editModal').classList.remove('active');
  editingTaskId = null;
}

// Save edited task
function handleSaveEdit() {
  if (!editingTaskId) return;
  
  const task = allTasks.find(t => t.id === editingTaskId);
  if (!task) return;
  
  // Get updated values
  const title = document.getElementById('editTaskTitle').value.trim();
  const category = document.getElementById('editTaskCategory').value;
  const priority = document.getElementById('editTaskPriority').value;
  const deadline = document.getElementById('editTaskDeadline').value;
  const notes = document.getElementById('editTaskNotes').value.trim();
  
  // Validate
  if (!title || !category || !priority || !deadline) {
    showNotification('Please fill in all required fields', 'error');
    return;
  }
  
  // Update task
  task.title = title;
  task.category = category;
  task.priority = priority;
  task.deadline = new Date(deadline).toISOString();
  task.notes = notes;
  
  // Save and update UI
  saveTasksToStorage();
  renderTasks();
  updateStats();
  closeEditModal();
  
  showNotification('Task updated successfully! ✅', 'success');
}

// Delete task with inline confirmation
function deleteTask(taskId) {
  const taskCard = document.querySelector(`[data-task-id="${taskId}"]`);
  if (!taskCard) return;
  
  const actionsDiv = taskCard.querySelector('.task-actions');
  const originalHTML = actionsDiv.innerHTML;
  
  // Replace actions with confirmation buttons
  actionsDiv.innerHTML = `
    <button class="action-btn delete confirm-delete" style="background: #fee2e2; color: #991b1b;">
      <i class="fas fa-check"></i> Confirm
    </button>
    <button class="action-btn cancel-delete" style="background: #f3f4f6;">
      <i class="fas fa-times"></i> Cancel
    </button>
  `;
  
  // Handle confirmation
  const confirmBtn = actionsDiv.querySelector('.confirm-delete');
  const cancelBtn = actionsDiv.querySelector('.cancel-delete');
  
  confirmBtn.addEventListener('click', () => {
    // Remove task
    allTasks = allTasks.filter(t => t.id !== taskId);
    saveTasksToStorage();
    renderTasks();
    updateStats();
    showNotification('Task deleted successfully! 🗑️', 'success');
  });
  
  cancelBtn.addEventListener('click', () => {
    actionsDiv.innerHTML = originalHTML;
    attachTaskEventListeners(taskCard, taskId);
  });
}

// ==================== RENDERING FUNCTIONS ====================

// Render all tasks based on current filters and sort
function renderTasks() {
  const container = document.getElementById('tasksContainer');
  
  // Filter and sort tasks
  let filteredTasks = filterTasks(allTasks);
  filteredTasks = sortTasks(filteredTasks);
  
  // Clear container
  container.innerHTML = '';
  
  // Show empty state if no tasks
  if (filteredTasks.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-clipboard-list"></i>
        <h3>No tasks found</h3>
        <p>${searchQuery ? 'Try a different search term 🔍' : 'Add your first task to get started! 🚀'}</p>
      </div>
    `;
    return;
  }
  
  // Render each task
  filteredTasks.forEach(task => {
    const taskCard = createTaskCard(task);
    container.appendChild(taskCard);
  });
}

// Create task card element
function createTaskCard(task) {
  const card = document.createElement('div');
  
  // Check if deadline has passed
  const isOverdue = new Date(task.deadline) < new Date() && !task.completed;
  
  card.className = `task-card ${task.completed ? 'completed' : ''} ${isOverdue ? 'overdue' : ''}`;
  card.setAttribute('data-task-id', task.id);
  card.setAttribute('draggable', 'true');
  
  // Format deadline
  const deadlineDate = new Date(task.deadline);
  const formattedDeadline = deadlineDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
  
  // Priority emoji
  const priorityEmoji = {
    high: '🔴',
    medium: '🟡',
    low: '🟢'
  };
  
  // Category emoji
  const categoryEmoji = {
    Assignments: '📝',
    Exams: '📖',
    Projects: '💼',
    Personal: '🎯'
  };
  
  card.innerHTML = `
    <div class="task-header">
      <div class="task-left">
        <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''}>
        <div class="task-info">
          <div class="task-title">${escapeHtml(task.title)}</div>
          <div class="task-meta">
            <span class="task-badge category-badge">
              ${categoryEmoji[task.category] || '📁'} ${task.category}
            </span>
            <span class="task-badge priority-badge ${task.priority}">
              ${priorityEmoji[task.priority]} ${task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
            </span>
            <span class="task-badge deadline-badge">
              <i class="fas fa-calendar"></i> ${formattedDeadline}${isOverdue ? ' ⚠️' : ''}
            </span>
          </div>
          ${task.notes ? `<div class="task-notes">${escapeHtml(task.notes)}</div>` : ''}
        </div>
      </div>
      <div class="task-actions">
        <button class="action-btn edit" title="Edit task">
          <i class="fas fa-edit"></i>
        </button>
        <button class="action-btn delete" title="Delete task">
          <i class="fas fa-trash"></i>
        </button>
      </div>
    </div>
  `;
  
  // Attach event listeners
  attachTaskEventListeners(card, task.id);
  
  return card;
}

// Attach event listeners to task card
function attachTaskEventListeners(card, taskId) {
  // Checkbox toggle
  const checkbox = card.querySelector('.task-checkbox');
  checkbox.addEventListener('change', () => toggleTaskComplete(taskId));
  
  // Edit button
  const editBtn = card.querySelector('.action-btn.edit');
  editBtn.addEventListener('click', () => openEditModal(taskId));
  
  // Delete button
  const deleteBtn = card.querySelector('.action-btn.delete');
  deleteBtn.addEventListener('click', () => deleteTask(taskId));
  
  // Drag and drop
  card.addEventListener('dragstart', handleDragStart);
  card.addEventListener('dragover', handleDragOver);
  card.addEventListener('drop', handleDrop);
  card.addEventListener('dragend', handleDragEnd);
}

// Update statistics
function updateStats() {
  const total = allTasks.length;
  const completed = allTasks.filter(t => t.completed).length;
  const pending = total - completed;
  const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
  
  document.getElementById('totalTasks').textContent = total;
  document.getElementById('completedTasks').textContent = completed;
  document.getElementById('pendingTasks').textContent = pending;
  document.getElementById('progressPercent').textContent = `${progress}%`;
  document.getElementById('progressFill').style.width = `${progress}%`;
}

// ==================== FILTER AND SORT FUNCTIONS ====================

// Filter tasks based on current filter and search query
function filterTasks(tasks) {
  let filtered = tasks;
  
  // Apply search filter
  if (searchQuery) {
    const query = searchQuery.toLowerCase();
    filtered = filtered.filter(task =>
      task.title.toLowerCase().includes(query) ||
      task.category.toLowerCase().includes(query) ||
      (task.notes && task.notes.toLowerCase().includes(query))
    );
  }
  
  // Apply category/status/priority filter
  if (currentFilter === 'completed') {
    filtered = filtered.filter(t => t.completed);
  } else if (currentFilter === 'pending') {
    filtered = filtered.filter(t => !t.completed);
  } else if (currentFilter === 'high' || currentFilter === 'medium' || currentFilter === 'low') {
    filtered = filtered.filter(t => t.priority === currentFilter);
  } else if (currentFilter === 'Assignments' || currentFilter === 'Exams' || currentFilter === 'Projects' || currentFilter === 'Personal') {
    filtered = filtered.filter(t => t.category === currentFilter);
  }
  
  return filtered;
}

// Sort tasks based on current sort option
function sortTasks(tasks) {
  const sorted = [...tasks];
  
  switch (currentSort) {
    case 'deadline':
      sorted.sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
      break;
    case 'priority':
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      sorted.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
      break;
    case 'recent':
      sorted.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      break;
  }
  
  return sorted;
}

// Handle search input
function handleSearch(e) {
  searchQuery = e.target.value.trim();
  renderTasks();
}

// Handle filter button click
function handleFilterClick(e) {
  const btn = e.currentTarget;
  const filter = btn.getAttribute('data-filter');
  
  // Update active state
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  
  currentFilter = filter;
  renderTasks();
}

// Handle sort button click
function handleSortClick(e) {
  const btn = e.currentTarget;
  const sort = btn.getAttribute('data-sort');
  
  // Update active state
  document.querySelectorAll('.sort-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  
  currentSort = sort;
  renderTasks();
}

// ==================== DRAG AND DROP FUNCTIONS ====================

function handleDragStart(e) {
  draggedTaskId = e.currentTarget.getAttribute('data-task-id');
  e.currentTarget.classList.add('dragging');
}

function handleDragOver(e) {
  e.preventDefault();
}

function handleDrop(e) {
  e.preventDefault();
  
  const dropTarget = e.currentTarget;
  const targetId = dropTarget.getAttribute('data-task-id');
  
  if (draggedTaskId && targetId && draggedTaskId !== targetId) {
    const draggedTask = allTasks.find(t => t.id === draggedTaskId);
    const targetTask = allTasks.find(t => t.id === targetId);
    
    if (draggedTask && targetTask) {
      // Swap order values
      const tempOrder = draggedTask.order;
      draggedTask.order = targetTask.order;
      targetTask.order = tempOrder;
      
      // Save and re-render
      saveTasksToStorage();
      renderTasks();
    }
  }
}

function handleDragEnd(e) {
  e.currentTarget.classList.remove('dragging');
  draggedTaskId = null;
}

// ==================== THEME FUNCTIONS ====================

function toggleTheme() {
  const isDark = document.body.classList.toggle('dark-mode');
  const icon = document.querySelector('.theme-toggle i');
  
  if (isDark) {
    icon.className = 'fas fa-sun';
    localStorage.setItem('theme', 'dark');
  } else {
    icon.className = 'fas fa-moon';
    localStorage.setItem('theme', 'light');
  }
}

function loadTheme() {
  const savedTheme = localStorage.getItem('theme');
  const icon = document.querySelector('.theme-toggle i');
  
  if (savedTheme === 'dark') {
    document.body.classList.add('dark-mode');
    icon.className = 'fas fa-sun';
  }
}

// ==================== POMODORO TIMER FUNCTIONS ====================

function startPomodoro() {
  if (pomodoroRunning) return;
  
  pomodoroRunning = true;
  document.getElementById('timerStart').style.display = 'none';
  document.getElementById('timerPause').style.display = 'inline-block';
  
  pomodoroInterval = setInterval(() => {
    if (pomodoroSeconds === 0) {
      if (pomodoroMinutes === 0) {
        // Timer finished
        resetPomodoro();
        showNotification('Pomodoro session complete! Take a break. ☕', 'success');
        
        // Play notification sound if possible
        if (notificationsEnabled) {
          new Notification('Study Timer Complete! 🎉', {
            body: '25 minutes of focused study completed. Time for a break!'
          });
        }
        return;
      }
      pomodoroMinutes--;
      pomodoroSeconds = 59;
    } else {
      pomodoroSeconds--;
    }
    
    updateTimerDisplay();
  }, 1000);
}

function pausePomodoro() {
  pomodoroRunning = false;
  clearInterval(pomodoroInterval);
  
  document.getElementById('timerStart').style.display = 'inline-block';
  document.getElementById('timerPause').style.display = 'none';
}

function resetPomodoro() {
  pomodoroRunning = false;
  clearInterval(pomodoroInterval);
  pomodoroMinutes = 25;
  pomodoroSeconds = 0;
  
  document.getElementById('timerStart').style.display = 'inline-block';
  document.getElementById('timerPause').style.display = 'none';
  
  updateTimerDisplay();
}

function updateTimerDisplay() {
  const display = document.getElementById('timerDisplay');
  const mins = String(pomodoroMinutes).padStart(2, '0');
  const secs = String(pomodoroSeconds).padStart(2, '0');
  display.textContent = `${mins}:${secs}`;
}

// ==================== NOTIFICATION FUNCTIONS ====================

function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().then(permission => {
      notificationsEnabled = permission === 'granted';
      if (notificationsEnabled) {
        showNotification('Notifications enabled! You\'ll be reminded of deadlines. 🔔', 'success');
      }
    });
  } else if ('Notification' in window && Notification.permission === 'granted') {
    notificationsEnabled = true;
  }
}

function scheduleNotification(task) {
  if (!notificationsEnabled) return;
  
  const deadlineTime = new Date(task.deadline).getTime();
  const now = Date.now();
  const timeUntilDeadline = deadlineTime - now;
  
  // Schedule notification 1 hour before deadline
  const oneHour = 60 * 60 * 1000;
  if (timeUntilDeadline > oneHour && timeUntilDeadline < 24 * oneHour) {
    setTimeout(() => {
      if (!task.completed) {
        new Notification('Task Deadline Reminder   ', {
          body: `"${task.title}" is due in 1 hour!`
        });
      }
    }, timeUntilDeadline - oneHour);
  }
}

function checkDeadlineReminders() {
  if (!notificationsEnabled) return;
  
  const now = new Date();
  const oneHour = 60 * 60 * 1000;
  
  allTasks.forEach(task => {
    if (!task.completed) {
      const deadlineTime = new Date(task.deadline).getTime();
      const timeUntilDeadline = deadlineTime - now.getTime();
      
      // Notify for tasks due within next hour
      if (timeUntilDeadline > 0 && timeUntilDeadline < oneHour) {
        const minutes = Math.round(timeUntilDeadline / 60000);
        new Notification('Upcoming Deadline! ⚠️', {
          body: `"${task.title}" is due in ${minutes} minutes!`
        });
      }
    }
  });
}

// ==================== EXPORT FUNCTIONS ====================

function exportAsTxt() {
  let content = 'STUDENT TASK MANAGER - TASK LIST\n';
  content += '='.repeat(50) + '\n\n';
  content += `Generated on: ${new Date().toLocaleString()}\n`;
  content += `Total Tasks: ${allTasks.length}\n`;
  content += `Completed: ${allTasks.filter(t => t.completed).length}\n`;
  content += `Pending: ${allTasks.filter(t => !t.completed).length}\n\n`;
  content += '='.repeat(50) + '\n\n';
  
  allTasks.forEach((task, index) => {
    content += `${index + 1}. ${task.title}\n`;
    content += `   Category: ${task.category}\n`;
    content += `   Priority: ${task.priority.toUpperCase()}\n`;
    content += `   Deadline: ${new Date(task.deadline).toLocaleString()}\n`;
    content += `   Status: ${task.completed ? 'COMPLETED ✅' : 'PENDING ⏳'}\n`;
    if (task.notes) {
      content += `   Notes: ${task.notes}\n`;
    }
    content += '\n';
  });
  
  downloadFile('student-tasks.txt', content, 'text/plain');
}

function exportAsJson() {
  const exportData = {
    exportDate: new Date().toISOString(),
    totalTasks: allTasks.length,
    completed: allTasks.filter(t => t.completed).length,
    pending: allTasks.filter(t => !t.completed).length,
    tasks: allTasks
  };
  
  const jsonContent = JSON.stringify(exportData, null, 2);
  downloadFile('student-tasks.json', jsonContent, 'application/json');
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  
  showNotification(`Exported as ${filename}   `, 'success');
}

// ==================== UTILITY FUNCTIONS ====================

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function showNotification(message, type = 'info') {
  // Create toast notification element
  const toast = document.createElement('div');
  toast.style.cssText = `
    position: fixed;
    bottom: 100px;
    left: 50%;
    transform: translateX(-50%);
    background: ${type === 'error' ? '#fee2e2' : type === 'success' ? '#dcfce7' : '#dbeafe'};
    color: ${type === 'error' ? '#991b1b' : type === 'success' ? '#166534' : '#1e40af'};
    padding: 16px 24px;
    border-radius: 12px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
    z-index: 10000;
    font-weight: 600;
    animation: slideUp 0.3s ease;
    max-width: 90%;
    text-align: center;
  `;
  toast.textContent = message;
  
  document.body.appendChild(toast);
  
  setTimeout(() => {
    toast.style.animation = 'slideDown 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ==================== START APPLICATION ====================
// Initialize app when page loads
init();
