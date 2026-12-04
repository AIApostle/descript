const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
const API = window.NICKEL_API_URL?.trim().replace(/\/+$/, "") || (isLocal ? "http://localhost:8001" : "");
const root = document.querySelector("#app");
let token = sessionStorage.getItem("nickel-session") || "";

function node(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

async function request(path, options = {}) {
  if (!API) {
    throw new Error("Nickel API URL is not configured. Set window.NICKEL_API_URL before loading the app.");
  }
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = body.detail;
    const details = Array.isArray(detail)
      ? detail.map((item) => item?.msg).filter((item) => typeof item === "string").join("; ")
      : detail;
    throw new Error(
      typeof details === "string" && details
        ? details
        : `Nickel request failed (${response.status})`,
    );
  }
  return response.status === 204 ? null : response.json();
}

function message(target, text, isError = false) {
  target.textContent = text;
  target.className = isError ? "notice error" : "notice";
}

function field(labelText, name, type = "text", required = true) {
  const label = node("label", "field");
  label.append(node("span", "", labelText));
  const input = node("input");
  input.name = name;
  input.type = type;
  input.required = required;
  label.append(input);
  return label;
}

function nickelBrand() {
  const brand = node("a", "nickel-brand");
  brand.href = "/";
  brand.append(node("span", "nickel-mark", "N"), node("span", "", "Nickel"));
  return brand;
}

function descriptAttribution() {
  const attribution = node("div", "descript-attribution");
  const logo = node("img", "descript-logo");
  logo.src = "/assets/descript-logo.png";
  logo.alt = "";
  attribution.append(logo, node("span", "", "Agent identity by Descript"));
  return attribution;
}

function renderAuth() {
  root.replaceChildren();
  const frame = node("section", "auth-layout");
  const intro = node("div", "auth-intro");
  intro.append(
    nickelBrand(),
    node("h1", "", "Your money stays yours."),
    node("p", "", "Open a Nickel account and choose which financial agents can access it."),
    descriptAttribution(),
  );
  const panel = node("div", "auth-panel");
  const tabs = node("div", "auth-tabs");
  const form = node("form", "auth-form");
  const notice = node("div", "notice");
  let mode = "login";

  function showForm() {
    form.replaceChildren();
    form.append(node("h2", "", mode === "login" ? "Sign in" : "Open an account"));
    if (mode === "register") form.append(field("Full name", "name"));
    form.append(field("Email", "email", "email"), field("Password", "password", "password"));
    const submit = node("button", "button primary", mode === "login" ? "Sign in" : "Open account");
    submit.type = "submit";
    form.append(submit);
  }

  for (const [value, label] of [["login", "Sign in"], ["register", "Open account"]]) {
    const tab = node("button", "tab", label);
    tab.type = "button";
    tab.addEventListener("click", () => {
      mode = value;
      tabs.querySelectorAll("button").forEach((item) => item.classList.toggle("selected", item === tab));
      message(notice, "");
      showForm();
    });
    tabs.append(tab);
  }
  tabs.firstElementChild.classList.add("selected");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const path = mode === "login" ? "/api/v1/auth/login" : "/api/v1/auth/register";
    try {
      const result = await request(path, { method: "POST", body: JSON.stringify(values) });
      token = result.access_token;
      sessionStorage.setItem("nickel-session", token);
      await renderDashboard();
    } catch (error) {
      message(notice, error.message, true);
    }
  });

  showForm();
  panel.append(tabs, form, notice);
  frame.append(intro, panel);
  root.append(frame);
}

function currency(amountKobo, currency = "NGN") {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(amountKobo / 100);
}

function section(title, description) {
  const wrapper = node("section", "section");
  const heading = node("div", "section-heading");
  heading.append(node("h2", "", title));
  if (description) heading.append(node("p", "", description));
  wrapper.append(heading);
  return wrapper;
}

function renderAccounts(accounts) {
  const area = node("div", "account-list");
  if (!accounts.length) {
    area.append(node("p", "empty", "No accounts are available yet."));
    return area;
  }
  for (const account of accounts) {
    const row = node("article", "account-row");
    const details = node("div");
    details.append(
      node("strong", "", account.name),
      node("span", "muted", `${account.number} · ${account.currency} · ${account.status}`),
    );
    row.append(details, node("strong", "balance", currency(account.balance_kobo, account.currency)));
    area.append(row);
  }
  return area;
}

function renderTransactions(transactions) {
  const area = node("div", "activity-list");
  if (!transactions.length) {
    area.append(node("p", "empty", "Transactions will appear here."));
    return area;
  }
  for (const transaction of transactions) {
    const row = node("article", "activity-row");
    row.append(
      node("strong", "", transaction.description),
      node("span", "muted", `${transaction.account_number} · ${transaction.actor_type}`),
      node("strong", transaction.amount_kobo < 0 ? "amount negative" : "amount", currency(transaction.amount_kobo)),
      node("time", "muted", new Date(transaction.created_at * 1000).toLocaleDateString()),
    );
    area.append(row);
  }
  return area;
}

function renderGrants(grants, refresh) {
  const area = node("div", "grant-list");
  if (!grants.length) {
    area.append(node("p", "empty", "No agents have been connected."));
    return area;
  }
  for (const grant of grants) {
    const row = node("article", "grant-row");
    const details = node("div");
    details.append(
      node("strong", "", grant.agent_address || grant.agent_id),
      node("code", "agent-id", grant.agent_id),
      node("span", "muted", grant.scopes.join(", ")),
      node("span", grant.revoked_at ? "grant-status revoked" : "grant-status", grant.revoked_at ? "Revoked" : "Active"),
    );
    row.append(details);
    if (!grant.revoked_at) {
      const revoke = node("button", "button quiet", "Revoke access");
      revoke.type = "button";
      revoke.addEventListener("click", async () => {
        try {
          await request(`/api/v1/customer/agent-grants/${encodeURIComponent(grant.id)}`, { method: "DELETE" });
          await refresh();
        } catch (error) {
          window.alert(error.message);
        }
      });
      row.append(revoke);
    }
    area.append(row);
  }
  return area;
}

function renderApprovals(approvals, refresh) {
  const area = node("div", "approval-list");
  const pending = approvals.filter((item) => item.status === "pending");
  if (!pending.length) {
    area.append(node("p", "empty", "No transfers need your approval."));
    return area;
  }
  for (const approval of pending) {
    const row = node("article", "approval-row");
    const details = node("div");
    details.append(
      node("strong", "", currency(approval.amount_kobo)),
      node("span", "muted", `${approval.description} · ${approval.reference}`),
      node("code", "agent-id", `Source ${approval.source_account_id} to ${approval.destination_account_id}`),
    );
    const actions = node("div", "approval-actions");
    for (const [action, label] of [["approve", "Approve"], ["reject", "Reject"]]) {
      const button = node("button", `button ${action === "approve" ? "primary" : "quiet"}`, label);
      button.type = "button";
      button.addEventListener("click", async () => {
        try {
          await request(`/api/v1/customer/approvals/${encodeURIComponent(approval.id)}/${action}`, {
            method: "POST",
          });
          await refresh();
        } catch (error) {
          window.alert(error.message);
        }
      });
      actions.append(button);
    }
    row.append(details, actions);
    area.append(row);
  }
  return area;
}

async function renderDashboard() {
  root.replaceChildren(node("p", "loading", "Loading your Nickel account…"));
  try {
    const [customer, accounts, transactions, grants, approvals, activity] = await Promise.all([
      request("/api/v1/auth/me"),
      request("/api/v1/accounts"),
      request("/api/v1/transactions?limit=10"),
      request("/api/v1/customer/agent-grants"),
      request("/api/v1/customer/approvals"),
      request("/api/v1/customer/agent-activity?limit=20"),
    ]);

    root.replaceChildren();
    const shell = node("div", "dashboard");
    const header = node("header", "topbar");
    const brand = nickelBrand();
    const accountLabel = node("div", "account-label");
    accountLabel.append(node("span", "", customer.name), node("span", "muted", customer.email));
    const signOut = node("button", "button quiet", "Sign out");
    signOut.type = "button";
    signOut.addEventListener("click", () => {
      token = "";
      sessionStorage.removeItem("nickel-session");
      renderAuth();
    });
    header.append(brand, descriptAttribution(), accountLabel, signOut);

    const title = node("div", "dashboard-title");
    title.append(node("p", "eyebrow", "CUSTOMER BANKING"), node("h1", "", "Good to see you, " + customer.name.split(" ")[0]));
    const customerId = node("div", "customer-reference");
    customerId.append(node("span", "muted", "Customer ID"), node("code", "", customer.id));
    const copyId = node("button", "button quiet", "Copy ID");
    copyId.type = "button";
    copyId.addEventListener("click", async () => {
      await navigator.clipboard.writeText(customer.id);
      copyId.textContent = "Copied";
      window.setTimeout(() => (copyId.textContent = "Copy ID"), 1200);
    });
    customerId.append(copyId);

    const grid = node("div", "dashboard-grid");
    const accountsSection = section("Your accounts", "Balances are held in Nickel's simulated ledger.");
    accountsSection.append(renderAccounts(accounts));

    const transactionsSection = section("Recent transactions", "Recent entries from your Nickel accounts.");
    transactionsSection.append(renderTransactions(transactions));

    const agentSection = section(
      "Agent access",
      "Add Nickie's Descript Agent ID from its Settings, then choose its permissions. Nickel verifies signed proof, not a shared password.",
    );
    const grantForm = node("form", "grant-form");
    const formNotice = node("div", "notice");
    grantForm.append(
      field("Descript Agent ID", "agent_id"),
      field("Agent address (optional)", "agent_address", "text", false),
    );
    const scopeGroup = node("fieldset", "scope-group");
    scopeGroup.append(node("legend", "", "Permissions"));
    const scopes = [
      ["accounts:read", "View account details"],
      ["balances:read", "Read balances"],
      ["transactions:read", "Read transaction history"],
      ["beneficiaries:read", "View beneficiaries"],
      ["transfers:prepare", "Prepare transfers for your approval"],
      ["transfers:read", "View transfer status"],
    ];
    for (const [value, labelText] of scopes) {
      const label = node("label", "check-field");
      const checkbox = node("input");
      checkbox.type = "checkbox";
      checkbox.name = "scopes";
      checkbox.value = value;
      checkbox.checked = ["accounts:read", "balances:read"].includes(value);
      label.append(checkbox, node("span", "", labelText));
      scopeGroup.append(label);
    }
    const grantSubmit = node("button", "button primary", "Connect agent");
    grantSubmit.type = "submit";
    grantForm.append(scopeGroup, grantSubmit);
    grantForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const values = new FormData(grantForm);
      const body = {
        agent_id: values.get("agent_id"),
        agent_address: values.get("agent_address") || null,
        scopes: values.getAll("scopes"),
      };
      try {
        await request("/api/v1/customer/agent-grants", { method: "POST", body: JSON.stringify(body) });
        await renderDashboard();
      } catch (error) {
        message(formNotice, error.message, true);
      }
    });
    agentSection.append(grantForm, formNotice, renderGrants(grants, renderDashboard));

    const approvalSection = section("Transfer approvals", "Every agent-prepared transfer waits for your decision.");
    approvalSection.append(renderApprovals(approvals, renderDashboard));

    const activitySection = section("Agent activity", "Recent actions taken with your authorization.");
    if (!activity.length) {
      activitySection.append(node("p", "empty", "Agent actions will appear here."));
    } else {
      const list = node("div", "activity-list");
      for (const entry of activity) {
        const row = node("article", "activity-row");
        row.append(
          node("strong", "", entry.operation.replaceAll("_", " ")),
          node("span", "muted", `${entry.agent_id} · ${entry.result}`),
          node("time", "muted", new Date(entry.created_at * 1000).toLocaleString()),
        );
        list.append(row);
      }
      activitySection.append(list);
    }

    grid.append(accountsSection, transactionsSection, agentSection, approvalSection, activitySection);
    shell.append(header, title, customerId, grid);
    root.append(shell);
  } catch (error) {
    token = "";
    sessionStorage.removeItem("nickel-session");
    renderAuth();
    const notice = node("div", "notice error", error.message);
    root.querySelector(".auth-panel")?.append(notice);
  }
}

if (token) renderDashboard();
else renderAuth();
