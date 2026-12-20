
// ========================================
// SPENDWISE - EXPENSE TRACKER
// ========================================

// 1. STORAGE AND DATA

const STORAGE = {
  transactions: "spendwise_transactions",
  budgets: "spendwise_budgets",
  goals: "spendwise_goals",
  theme: "spendwise_theme"
};

function loadData(key, fallback = []) {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
}

let transactions = loadData(STORAGE.transactions);
let budgets = loadData(STORAGE.budgets);
let goals = loadData(STORAGE.goals);

function saveData() {
  localStorage.setItem(STORAGE.transactions, JSON.stringify(transactions));
  localStorage.setItem(STORAGE.budgets, JSON.stringify(budgets));
  localStorage.setItem(STORAGE.goals, JSON.stringify(goals));
}

// 2. HELPER FUNCTIONS

const $ = id => document.getElementById(id);

const money = amount =>
  "₹" + Number(amount || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2
  });

const todayString = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString().slice(0, 10);
};

const currentMonth = () => todayString().slice(0, 7);

const escapeHTML = value =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

const categoryIcons = {
  Food: "utensils",
  Shopping: "shopping-bag",
  Travel: "plane",
  Education: "book-open",
  Bills: "receipt",
  Entertainment: "clapperboard",
  Health: "heart-pulse",
  Salary: "wallet",
  Freelance: "laptop",
  Other: "circle-dollar-sign"
};

const chartColors = [
  "#8065e8",
  "#27b58a",
  "#f0ad54",
  "#e76e85",
  "#54a5dd",
  "#b18ae8",
  "#64b5a1",
  "#d6a4a4",
  "#8b9bd4",
  "#b0a17a"
];

let overviewChart = null;
let categoryChart = null;
let analyticsChart = null;

function refreshIcons() {
  if (window.lucide) {
    lucide.createIcons();
  }
}

function showToast(message) {
  const old = document.querySelector(".toast");
  if (old) old.remove();

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => toast.remove(), 2600);
}

function openModal(id) {
  $(id).classList.add("show");
}

function closeModal(id) {
  $(id).classList.remove("show");
}

// 3. PAGE NAVIGATION

const pageDetails = {
  dashboard: ["Dashboard", "Here's what's happening with your money."],
  transactions: ["Transactions", "View and manage your financial activity."],
  budgets: ["Budgets", "Plan your spending and stay within limits."],
  goals: ["Savings Goals", "Keep moving towards your financial goals."],
  analytics: ["Analytics", "Understand your financial habits."]
};

function navigate(page) {
  if (!pageDetails[page]) return;

  document.querySelectorAll(".page").forEach(section => {
    section.classList.toggle("active", section.id === page);
  });

  document.querySelectorAll(".nav-link[data-page]").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  $("pageTitle").textContent = pageDetails[page][0];
  $("pageSubtitle").textContent = pageDetails[page][1];

  if (page === "analytics") updateAnalytics();

  refreshIcons();
}

document.querySelectorAll(".nav-link[data-page]").forEach(button => {
  button.addEventListener("click", () => navigate(button.dataset.page));
});

document.querySelectorAll("[data-goto]").forEach(button => {
  button.addEventListener("click", () => navigate(button.dataset.goto));
});

// 4. TRANSACTION MANAGEMENT

function getTransactionTotals(list) {
  return list.reduce((result, item) => {
    const amount = Number(item.amount);

    if (item.type === "income") result.income += amount;
    else result.expense += amount;

    return result;
  }, { income: 0, expense: 0 });
}

function getCurrentMonthTransactions() {
  return transactions.filter(item =>
    item.date.startsWith(currentMonth())
  );
}

function transactionRow(item, showActions = false) {
  const icon = categoryIcons[item.category] || "circle-dollar-sign";
  const sign = item.type === "income" ? "+" : "-";

  return `
    <div class="transaction-row">
      <div class="transaction-icon">
        <i data-lucide="${icon}"></i>
      </div>

      <div class="transaction-info">
        <strong>${escapeHTML(item.description)}</strong>
        <small>
          ${escapeHTML(item.category)} · ${escapeHTML(item.date)}
        </small>
      </div>

      <div class="transaction-amount ${item.type}">
        ${sign}${money(item.amount)}
      </div>

      ${showActions ? `
        <div class="row-actions">
          <button class="icon-btn edit-btn" data-id="${escapeHTML(item.id)}" title="Edit">
            <i data-lucide="pencil"></i>
          </button>
          <button class="icon-btn delete-btn" data-id="${escapeHTML(item.id)}" title="Delete">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      ` : ""}
    </div>
  `;
}

function renderTransactionList(elementId, list, actions = false) {
  const container = $(elementId);

  if (!list.length) {
    container.innerHTML = `
      <div class="empty-state">
        <i data-lucide="receipt"></i>
        <p>No transactions found.</p>
        <p>Add your first transaction to get started!</p>
      </div>
    `;
  } else {
    container.innerHTML = list.map(item =>
      transactionRow(item, actions)
    ).join("");
  }

  refreshIcons();
}

function updateDashboard() {
  const monthTransactions = getCurrentMonthTransactions();

  const allTotals = getTransactionTotals(transactions);
  const monthTotals = getTransactionTotals(monthTransactions);

  const balance = allTotals.income - allTotals.expense;
  const savings = monthTotals.income - monthTotals.expense;

  $("balance").textContent = money(balance);
  $("income").textContent = money(monthTotals.income);
  $("expense").textContent = money(monthTotals.expense);
  $("savings").textContent = money(savings);

  const recent = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id))
    .slice(0, 5);

  renderTransactionList("recentTransactions", recent);

  updateCharts();
}

function addOrUpdateTransaction(event) {
  event.preventDefault();

  const id = $("transactionId").value;
  const description = $("description").value.trim();
  const amount = Number($("amount").value);
  const category = $("category").value;
  const date = $("date").value;
  const note = $("note").value.trim();
  const type = document.querySelector('input[name="type"]:checked').value;

  if (!description || !Number.isFinite(amount) || amount <= 0 ||
      amount > 1000000000 || !date || date > todayString()) {
    showToast("Please enter valid transaction details.");
    return;
  }

  const transaction = {
    id: id || String(Date.now()),
    description,
    amount,
    category,
    date,
    note,
    type
  };

  if (id) {
    transactions = transactions.map(item =>
      item.id === id ? transaction : item
    );
    showToast("Transaction updated successfully!");
  } else {
    transactions.push(transaction);
    showToast("Transaction added successfully!");
  }

  saveData();
  $("transactionForm").reset();
  $("transactionId").value = "";
  $("date").value = todayString();
  closeModal("transactionModal");
  refreshAll();
}

$("transactionForm").addEventListener("submit", addOrUpdateTransaction);

function editTransaction(id) {
  const item = transactions.find(transaction => transaction.id === id);
  if (!item) return;

  $("transactionId").value = item.id;
  $("description").value = item.description;
  $("amount").value = item.amount;
  $("category").value = item.category;
  $("date").value = item.date;
  $("note").value = item.note || "";

  document.querySelector(
    `input[name="type"][value="${item.type}"]`
  ).checked = true;

  $("modalTitle").textContent = "Edit Transaction";
  openModal("transactionModal");
}

function deleteTransaction(id) {
  if (!confirm("Are you sure you want to delete this transaction?")) return;

  transactions = transactions.filter(item => item.id !== id);

  saveData();
  refreshAll();
  showToast("Transaction deleted.");
}

function resetTransactionForm() {
  $("transactionForm").reset();
  $("transactionId").value = "";
  $("date").value = todayString();
  $("modalTitle").textContent = "Add Transaction";
  document.querySelector('input[name="type"][value="expense"]').checked = true;
}

$("addBtn").addEventListener("click", () => {
  resetTransactionForm();
  openModal("transactionModal");
});

// 5. TRANSACTION SEARCH AND FILTER

function filterTransactions() {
  const query = $("searchInput").value.toLowerCase().trim();
  const type = $("typeFilter").value;
  const category = $("categoryFilter").value;

  const filtered = transactions.filter(item => {
    const matchesSearch =
      item.description.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query);

    const matchesType = type === "all" || item.type === type;
    const matchesCategory = category === "all" || item.category === category;

    return matchesSearch && matchesType && matchesCategory;
  }).sort((a, b) => b.date.localeCompare(a.date));

  $("transactionCount").textContent =
    `${filtered.length} transaction(s)`;

  renderTransactionList("allTransactions", filtered, true);
}

["searchInput", "typeFilter", "categoryFilter"].forEach(id => {
  $(id).addEventListener("input", filterTransactions);
  $(id).addEventListener("change", filterTransactions);
});

// Event delegation for edit and delete buttons
document.addEventListener("click", event => {
  const editButton = event.target.closest(".edit-btn");
  const deleteButton = event.target.closest(".delete-btn");

  if (editButton) editTransaction(editButton.dataset.id);
  if (deleteButton) deleteTransaction(deleteButton.dataset.id);
});

// 6. CHARTS

function updateCharts() {
  if (!window.Chart) return;

  const year = todayString().slice(0, 4);

  const incomeByMonth = Array(12).fill(0);
  const expenseByMonth = Array(12).fill(0);

  transactions.forEach(item => {
    if (!item.date.startsWith(year)) return;

    const month = Number(item.date.slice(5, 7)) - 1;

    if (item.type === "income") incomeByMonth[month] += Number(item.amount);
    else expenseByMonth[month] += Number(item.amount);
  });

  const monthLabels = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  const overviewCanvas = $("overviewChart");

  if (overviewChart) overviewChart.destroy();

  overviewChart = new Chart(overviewCanvas, {
    type: "bar",
    data: {
      labels: monthLabels,
      datasets: [
        {
          label: "Income",
          data: incomeByMonth,
          backgroundColor: "#28b58b",
          borderRadius: 5
        },
        {
          label: "Expenses",
          data: expenseByMonth,
          backgroundColor: "#e67c91",
          borderRadius: 5
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } },
      scales: {
        y: { beginAtZero: true, grid: { color: "#88888818" } },
        x: { grid: { display: false } }
      }
    }
  });

  const categoryTotals = {};

  transactions.filter(item =>
    item.type === "expense" &&
    item.date.startsWith(currentMonth())
  ).forEach(item => {
    categoryTotals[item.category] =
      (categoryTotals[item.category] || 0) + Number(item.amount);
  });

  const categoryNames = Object.keys(categoryTotals);
  const categoryValues = Object.values(categoryTotals);

  if (categoryChart) categoryChart.destroy();

  categoryChart = new Chart($("categoryChart"), {
    type: "doughnut",
    data: {
      labels: categoryNames.length ? categoryNames : ["No expenses yet"],
      datasets: [{
        data: categoryValues.length ? categoryValues : [1],
        backgroundColor: categoryNames.length
          ? categoryNames.map((_, i) => chartColors[i % chartColors.length])
          : ["#d9d9e3"],
        borderWidth: 0,
        hoverOffset: 5
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "70%",
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: categoryNames.length > 0,
          callbacks: {
            label: context => `${context.label}: ${money(context.raw)}`
          }
        }
      }
    }
  });

  $("categoryLegend").innerHTML = categoryNames.map((name, i) => `
    <div class="legend-item">
      <span class="legend-dot" style="background:${chartColors[i % chartColors.length]}"></span>
      ${escapeHTML(name)}: ${money(categoryValues[i])}
    </div>
  `).join("") || '<span class="muted">No expenses recorded this month.</span>';
}

// 7. BUDGET MANAGEMENT

function getBudgetSpending(category) {
  return getCurrentMonthTransactions()
    .filter(item => item.type === "expense" && item.category === category)
    .reduce((total, item) => total + Number(item.amount), 0);
}

function updateBudgets() {
  const totalBudget = budgets.reduce((sum, item) => sum + Number(item.amount), 0);

  const monthExpenses = getTransactionTotals(getCurrentMonthTransactions()).expense;

  $("budgetSummary").innerHTML = `
    <div class="stat-card">
      <span>Total Budget</span>
      <h2>${money(totalBudget)}</h2>
    </div>
    <div class="stat-card">
      <span>Amount Spent</span>
      <h2 class="red">${money(monthExpenses)}</h2>
    </div>
    <div class="stat-card">
      <span>Budget Remaining</span>
      <h2 class="${totalBudget - monthExpenses < 0 ? "red" : "green"}">
        ${money(totalBudget - monthExpenses)}
      </h2>
    </div>
  `;

  if (!budgets.length) {
    $("budgetList").innerHTML = `
      <div class="empty-state">
        <i data-lucide="target"></i>
        <p>No budgets created yet.</p>
        <p>Set a budget to start controlling your expenses.</p>
      </div>
    `;
    refreshIcons();
    return;
  }

  $("budgetList").innerHTML = budgets.map(item => {
    const spent = getBudgetSpending(item.category);
    const percentage = spent / Number(item.amount) * 100;
    const width = Math.min(percentage, 100);

    const status = percentage >= 100
      ? "danger"
      : percentage >= 75 ? "warning" : "";

    return `
      <div class="budget-item">
        <div class="budget-info">
          <strong>${escapeHTML(item.category)}</strong>
          <span>${money(spent)} / ${money(item.amount)}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${status}" style="width:${width}%"></div>
        </div>
        <div class="budget-note">
          ${percentage >= 100
            ? "Budget limit reached or exceeded."
            : `${Math.round(percentage)}% used · ${money(Math.max(0, Number(item.amount)-spent))} remaining`}
          <button class="text-btn remove-budget" data-id="${escapeHTML(item.id)}">Remove</button>
        </div>
      </div>
    `;
  }).join("");
}

$("addBudgetBtn").addEventListener("click", () => {
  $("budgetForm").reset();
  openModal("budgetModal");
});

$("budgetForm").addEventListener("submit", event => {
  event.preventDefault();

  const category = $("budgetCategory").value;
  const amount = Number($("budgetAmount").value);

  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
    showToast("Enter a valid budget amount.");
    return;
  }

  const existing = budgets.find(item => item.category === category);

  if (existing) {
    existing.amount = amount;
  } else {
    budgets.push({ id: String(Date.now()), category, amount });
  }

  saveData();
  updateBudgets();
  closeModal("budgetModal");
  showToast("Budget saved successfully!");
});

document.addEventListener("click", event => {
  const button = event.target.closest(".remove-budget");
  if (!button) return;

  budgets = budgets.filter(item => item.id !== button.dataset.id);
  saveData();
  updateBudgets();
  showToast("Budget removed.");
});

// 8. SAVINGS GOALS

function updateGoals() {
  if (!goals.length) {
    $("goalList").innerHTML = `
      <div class="empty-state">
        <i data-lucide="piggy-bank"></i>
        <p>No savings goals yet.</p>
        <p>Create your first goal and start saving!</p>
      </div>
    `;
    refreshIcons();
    return;
  }

  $("goalList").innerHTML = goals.map(item => {
    const target = Number(item.target);
    const saved = Number(item.saved);
    const percentage = target > 0 ? saved / target * 100 : 0;

    return `
      <div class="goal-card">
        <h3>${escapeHTML(item.name)}</h3>
        <p>Keep saving towards your goal!</p>
        <strong>${money(saved)}</strong>
        <div class="goal-footer">
          <span>Target: ${money(target)}</span>
          <span>${Math.round(percentage)}%</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${Math.min(percentage, 100)}%"></div>
        </div>
        <div class="goal-footer">
          <span>${saved >= target ? "Goal completed!" : money(Math.max(0, target-saved)) + " remaining"}</span>
        </div>
        <button class="text-btn contribute-goal" data-id="${escapeHTML(item.id)}">+ Add Savings</button>
        <button class="text-btn delete-goal" data-id="${escapeHTML(item.id)}">Delete</button>
      </div>
    `;
  }).join("");
}

$("addGoalBtn").addEventListener("click", () => {
  $("goalForm").reset();
  $("goalSaved").value = 0;
  openModal("goalModal");
});

$("goalForm").addEventListener("submit", event => {
  event.preventDefault();

  const name = $("goalName").value.trim();
  const target = Number($("goalTarget").value);
  const saved = Number($("goalSaved").value);

  if (!name || !Number.isFinite(target) || target <= 0 ||
      target > 1000000000 || !Number.isFinite(saved) ||
      saved < 0 || saved > 1000000000) {
    showToast("Please enter valid goal details.");
    return;
  }

  goals.push({
    id: String(Date.now()),
    name,
    target,
    saved
  });

  saveData();
  updateGoals();
  closeModal("goalModal");
  showToast("Savings goal created!");
});

document.addEventListener("click", event => {
  const contribute = event.target.closest(".contribute-goal");
  const remove = event.target.closest(".delete-goal");

  if (contribute) {
    const goal = goals.find(item => item.id === contribute.dataset.id);
    if (!goal) return;

    const amount = Number(prompt("How much would you like to add to savings?"));

    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
      showToast("Enter a valid savings amount.");
      return;
    }

    goal.saved = Number(goal.saved) + amount;
    saveData();
    updateGoals();
    showToast("Savings progress updated!");
  }

  if (remove) {
    if (!confirm("Delete this savings goal?")) return;

    goals = goals.filter(item => item.id !== remove.dataset.id);
    saveData();
    updateGoals();
    showToast("Goal deleted.");
  }
});

// 9. ANALYTICS

function updateAnalytics() {
  const expenses = transactions.filter(item => item.type === "expense");

  const totalExpense = expenses.reduce(
    (sum, item) => sum + Number(item.amount), 0
  );

  const average = expenses.length ? totalExpense / expenses.length : 0;

  const highest = expenses.length
    ? Math.max(...expenses.map(item => Number(item.amount)))
    : 0;

  const categories = {};

  expenses.forEach(item => {
    categories[item.category] =
      (categories[item.category] || 0) + Number(item.amount);
  });

  const topCategory = Object.entries(categories)
    .sort((a, b) => b[1] - a[1])[0];

  $("averageExpense").textContent = money(average);
  $("totalCount").textContent = transactions.length;
  $("highestExpense").textContent = money(highest);
  $("topCategory").textContent = topCategory ? topCategory[0] : "—";

  const year = todayString().slice(0, 4);

  const monthlyExpenses = Array(12).fill(0);

  expenses.forEach(item => {
    if (item.date.startsWith(year)) {
      const month = Number(item.date.slice(5, 7)) - 1;
      monthlyExpenses[month] += Number(item.amount);
    }
  });

  if (analyticsChart) analyticsChart.destroy();

  analyticsChart = new Chart($("analyticsChart"), {
    type: "line",
    data: {
      labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      datasets: [{
        label: "Monthly Expenses",
        data: monthlyExpenses,
        borderColor: "#8065e8",
        backgroundColor: "rgba(128,101,232,.12)",
        fill: true,
        tension: .4,
        pointRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } },
      scales: {
        y: { beginAtZero: true },
        x: { grid: { display: false } }
      }
    }
  });
}

// 10. EXPORT TRANSACTIONS TO CSV

$("exportBtn").addEventListener("click", () => {
  if (!transactions.length) {
    showToast("There are no transactions to export.");
    return;
  }

  const headers = [
    "Description", "Type", "Category", "Amount", "Date", "Note"
  ];

  const rows = transactions.map(item => [
    item.description,
    item.type,
    item.category,
    item.amount,
    item.date,
    item.note || ""
  ]);

  const csv = [headers, ...rows].map(row =>
    row.map(value =>
      `"${String(value).replace(/"/g, '""')}"`
    ).join(",")
  ).join("\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "SpendWise_Transactions.csv";
  link.click();

  URL.revokeObjectURL(url);
  showToast("CSV file exported!");
});

// 11. DARK MODE

function applyTheme(theme) {
  document.body.classList.toggle("dark", theme === "dark");

  $("themeBtn").innerHTML = theme === "dark"
    ? '<i data-lucide="sun"></i> Light Mode'
    : '<i data-lucide="moon"></i> Dark Mode';

  localStorage.setItem(STORAGE.theme, theme);
  refreshIcons();
}

$("themeBtn").addEventListener("click", () => {
  const next = document.body.classList.contains("dark")
    ? "light" : "dark";

  applyTheme(next);
});

// 12. MODAL CLOSE CONTROLS

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () =>
    closeModal(button.dataset.close)
  );
});

document.querySelectorAll(".modal-overlay").forEach(overlay => {
  overlay.addEventListener("click", event => {
    if (event.target === overlay) closeModal(overlay.id);
  });
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    document.querySelectorAll(".modal-overlay.show").forEach(modal => {
      closeModal(modal.id);
    });
  }
});

// 13. REFRESH ALL SECTIONS

function refreshAll() {
  updateDashboard();
  filterTransactions();
  updateBudgets();
  updateGoals();

  if ($("analytics").classList.contains("active")) {
    updateAnalytics();
  }

  refreshIcons();
}

// 14. INITIALIZE APPLICATION

function initializeApp() {
  $("today").textContent = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });

  $("date").value = todayString();

  const savedTheme = localStorage.getItem(STORAGE.theme);
  applyTheme(savedTheme || "light");

  refreshAll();

  console.log("SpendWise initialized successfully!");
}

initializeApp();
