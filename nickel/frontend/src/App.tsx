import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowClockwise,
  Bank,
  CheckCircle,
  Copy,
  SignOut,
  WarningCircle,
} from "@phosphor-icons/react";

type Customer = {
  id: string;
  name: string;
  email: string;
};

type Account = {
  id: string;
  number: string;
  name: string;
  currency: string;
  status: string;
  balance_kobo: number;
};

type Transaction = {
  id: string;
  reference: string;
  description: string;
  actor_type: string;
  account_number: string;
  amount_kobo: number;
  created_at: number;
};

type AgentGrant = {
  id: string;
  agent_id: string;
  agent_address: string | null;
  scopes: string[];
  revoked_at: number | null;
};

type Approval = {
  id: string;
  status: string;
  amount_kobo: number;
  description: string;
  reference: string;
  source_account_id: string;
  destination_account_id: string;
  expires_at: number;
};

type AgentActivity = {
  id: string;
  agent_id: string;
  operation: string;
  result: string;
  created_at: number;
};

type DashboardData = {
  customer: Customer;
  accounts: Account[];
  transactions: Transaction[];
  grants: AgentGrant[];
  approvals: Approval[];
  activity: AgentActivity[];
};

type AuthResponse = {
  access_token: string;
  customer: Customer;
};

type Notice = {
  text: string;
  error?: boolean;
};

const API = import.meta.env.VITE_NICKEL_API_URL?.trim().replace(/\/+$/, "") ||
  (import.meta.env.DEV ? "http://localhost:8001" : "");
const SESSION_KEY = "nickel-session";

const agentScopes = [
  ["accounts:read", "View account details"],
  ["balances:read", "Read balances"],
  ["transactions:read", "Read transaction history"],
  ["beneficiaries:read", "View beneficiaries"],
  ["transfers:prepare", "Prepare transfers for your approval"],
  ["transfers:read", "View transfer status"],
] as const;

class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function readableError(body: unknown, fallback: string) {
  if (!body || typeof body !== "object" || !("detail" in body)) return fallback;
  const detail = body.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => item && typeof item === "object" && "msg" in item ? item.msg : null)
      .filter((item): item is string => typeof item === "string");
    if (messages.length) return messages.join("; ");
  }
  return fallback;
}

function formatCurrency(amountKobo: number, currency = "NGN") {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(amountKobo / 100);
}

function formatDate(timestamp: number, includeTime = false) {
  const date = new Date(timestamp * 1000);
  return includeTime ? date.toLocaleString() : date.toLocaleDateString();
}

function useNickelApi(token: string) {
  return async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!API) {
      throw new Error("Nickel API URL is not configured. Set VITE_NICKEL_API_URL in the frontend host.");
    }

    const headers = new Headers(init.headers);
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (token) headers.set("Authorization", `Bearer ${token}`);

    const response = await fetch(`${API}${path}`, { ...init, headers });
    const body: unknown = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
      throw new ApiError(readableError(body, `Nickel request failed (${response.status})`), response.status);
    }
    return body as T;
  };
}

function Brand() {
  return (
    <a className="nickel-brand" href="/" aria-label="Nickel home">
      <span className="nickel-mark"><Bank size={19} weight="fill" /></span>
      <span>Nickel</span>
    </a>
  );
}

function DescriptLink() {
  return (
    <a className="descript-attribution" href="https://descript-ffch.onrender.com/docs" target="_blank" rel="noreferrer">
      <img className="descript-logo" src="/assets/descript-logo.png" alt="" />
      <span>Agent identity by Descript</span>
    </a>
  );
}

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(SESSION_KEY) ?? "");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<Notice | null>(null);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState("");
  const [dashboardNotice, setDashboardNotice] = useState<Notice | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [agentId, setAgentId] = useState("");
  const [agentAddress, setAgentAddress] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>(["accounts:read", "balances:read"]);
  const [busyAction, setBusyAction] = useState("");
  const [customerIdCopied, setCustomerIdCopied] = useState(false);
  const request = useNickelApi(token);

  useEffect(() => {
    if (!token) {
      setDashboard(null);
      setDashboardError("");
      setDashboardLoading(false);
      return;
    }
    if (!API) {
      setDashboardError("Nickel API URL is not configured. Set VITE_NICKEL_API_URL in the frontend host.");
      return;
    }

    const controller = new AbortController();
    setDashboardLoading(true);
    setDashboardError("");
    Promise.all([
      request<Customer>("/api/v1/auth/me", { signal: controller.signal }),
      request<Account[]>("/api/v1/accounts", { signal: controller.signal }),
      request<Transaction[]>("/api/v1/transactions?limit=10", { signal: controller.signal }),
      request<AgentGrant[]>("/api/v1/customer/agent-grants", { signal: controller.signal }),
      request<Approval[]>("/api/v1/customer/approvals", { signal: controller.signal }),
      request<AgentActivity[]>("/api/v1/customer/agent-activity?limit=20", { signal: controller.signal }),
    ])
      .then(([customer, accounts, transactions, grants, approvals, activity]) => {
        setDashboard({ customer, accounts, transactions, grants, approvals, activity });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          sessionStorage.removeItem(SESSION_KEY);
          setToken("");
          setAuthNotice({ text: "Your session expired. Please sign in again.", error: true });
          return;
        }
        setDashboardError(error instanceof Error ? error.message : "Nickel could not load your account.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setDashboardLoading(false);
      });

    return () => controller.abort();
  }, [token, reloadKey]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      const body = authMode === "register"
        ? { name: name.trim(), email: email.trim(), password }
        : { email: email.trim(), password };
      const result = await useNickelApi("")<AuthResponse>(
        authMode === "register" ? "/api/v1/auth/register" : "/api/v1/auth/login",
        { method: "POST", body: JSON.stringify(body) },
      );
      sessionStorage.setItem(SESSION_KEY, result.access_token);
      setToken(result.access_token);
      setPassword("");
    } catch (error) {
      setAuthNotice({
        text: error instanceof Error ? error.message : "Nickel could not sign you in.",
        error: true,
      });
    } finally {
      setAuthBusy(false);
    }
  }

  function signOut() {
    sessionStorage.removeItem(SESSION_KEY);
    setToken("");
    setDashboardNotice(null);
  }

  async function createGrant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedScopes.length) {
      setDashboardNotice({ text: "Choose at least one permission.", error: true });
      return;
    }
    setBusyAction("grant");
    setDashboardNotice(null);
    try {
      await request("/api/v1/customer/agent-grants", {
        method: "POST",
        body: JSON.stringify({
          agent_id: agentId.trim(),
          agent_address: agentAddress.trim() || null,
          scopes: selectedScopes,
        }),
      });
      setAgentId("");
      setAgentAddress("");
      setDashboardNotice({ text: "Agent permissions saved." });
      setReloadKey((current) => current + 1);
    } catch (error) {
      setDashboardNotice({
        text: error instanceof Error ? error.message : "Could not connect this agent.",
        error: true,
      });
    } finally {
      setBusyAction("");
    }
  }

  async function runAction(actionId: string, path: string, successMessage: string) {
    setBusyAction(actionId);
    setDashboardNotice(null);
    try {
      await request(path, { method: "POST" });
      setDashboardNotice({ text: successMessage });
      setReloadKey((current) => current + 1);
    } catch (error) {
      setDashboardNotice({
        text: error instanceof Error ? error.message : "Nickel could not complete this action.",
        error: true,
      });
    } finally {
      setBusyAction("");
    }
  }

  async function revokeGrant(grant: AgentGrant) {
    const actionId = `revoke:${grant.id}`;
    setBusyAction(actionId);
    setDashboardNotice(null);
    try {
      await request(`/api/v1/customer/agent-grants/${encodeURIComponent(grant.id)}`, { method: "DELETE" });
      setDashboardNotice({ text: "Agent access revoked." });
      setReloadKey((current) => current + 1);
    } catch (error) {
      setDashboardNotice({
        text: error instanceof Error ? error.message : "Could not revoke agent access.",
        error: true,
      });
    } finally {
      setBusyAction("");
    }
  }

  async function copyCustomerId() {
    if (!dashboard) return;
    try {
      await navigator.clipboard.writeText(dashboard.customer.id);
      setCustomerIdCopied(true);
      window.setTimeout(() => setCustomerIdCopied(false), 1400);
    } catch {
      setDashboardNotice({ text: "Could not copy the customer ID. Select and copy it instead.", error: true });
    }
  }

  if (!token) {
    return (
      <main className="page-shell">
        <section className="auth-layout" aria-labelledby="auth-title">
          <div className="auth-intro">
            <Brand />
            <h1 id="auth-title">Your money stays yours.</h1>
            <p>Open a Nickel account and choose which financial agents can access it.</p>
            <DescriptLink />
            <p className="fine-print">Agent access is permission-based. Transfers still require your approval.</p>
          </div>
          <section className="auth-panel" aria-label="Nickel account access">
            <div className="auth-tabs" role="tablist" aria-label="Account access">
              <button
                type="button"
                role="tab"
                aria-selected={authMode === "login"}
                className={`tab${authMode === "login" ? " selected" : ""}`}
                onClick={() => {
                  setAuthMode("login");
                  setAuthNotice(null);
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === "register"}
                className={`tab${authMode === "register" ? " selected" : ""}`}
                onClick={() => {
                  setAuthMode("register");
                  setAuthNotice(null);
                }}
              >
                Open account
              </button>
            </div>
            {!API && (
              <p className="notice error" role="alert">
                Nickel API URL is not set. Configure VITE_NICKEL_API_URL in Vercel before deploying.
              </p>
            )}
            {authNotice && <p className={`notice${authNotice.error ? " error" : ""}`} role="alert">{authNotice.text}</p>}
            <form className="auth-form" onSubmit={(event) => void submitAuth(event)}>
              <h2>{authMode === "login" ? "Welcome back" : "Create your account"}</h2>
              {authMode === "register" && (
                <label className="field">
                  Full name
                  <input
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={120}
                    required
                  />
                </label>
              )}
              <label className="field">
                Email address
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  maxLength={254}
                  required
                />
              </label>
              <label className="field">
                Password
                <input
                  type="password"
                  autoComplete={authMode === "register" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={authMode === "register" ? 10 : 1}
                  maxLength={256}
                  required
                />
                {authMode === "register" && <small>Use at least 10 characters.</small>}
              </label>
              <button className="button primary" type="submit" disabled={authBusy || !API}>
                {authBusy ? "Please wait..." : authMode === "login" ? "Sign in" : "Open account"}
              </button>
            </form>
          </section>
        </section>
      </main>
    );
  }

  if (dashboardLoading && !dashboard) {
    return <main className="page-shell"><p className="loading" role="status">Loading your Nickel account...</p></main>;
  }

  if (dashboardError && !dashboard) {
    return (
      <main className="page-shell">
        <section className="load-error" role="alert">
          <WarningCircle size={22} />
          <p>{dashboardError}</p>
          <button className="button quiet" onClick={() => setReloadKey((current) => current + 1)}>
            <ArrowClockwise size={16} /> Retry
          </button>
          <button className="text-button" onClick={signOut}>Sign out</button>
        </section>
      </main>
    );
  }

  if (!dashboard) return null;

  const pendingApprovals = dashboard.approvals.filter((item) => item.status === "pending");

  return (
    <main className="page-shell">
      <div className="dashboard">
        <header className="topbar">
          <Brand />
          <DescriptLink />
          <div className="account-label">
            <span>{dashboard.customer.name}</span>
            <span className="muted">{dashboard.customer.email}</span>
          </div>
          <button className="button quiet sign-out" onClick={signOut}>
            <SignOut size={16} /> Sign out
          </button>
        </header>

        <div className="dashboard-title">
          <p className="eyebrow">CUSTOMER BANKING</p>
          <h1>Good to see you, {dashboard.customer.name.split(" ")[0]}</h1>
        </div>

        <div className="customer-reference">
          <span className="muted">Customer ID</span>
          <code>{dashboard.customer.id}</code>
          <button className="button quiet" type="button" onClick={() => void copyCustomerId()}>
            <Copy size={15} /> {customerIdCopied ? "Copied" : "Copy ID"}
          </button>
        </div>

        {dashboardError && (
          <div className="notice error" role="alert">
            {dashboardError}
            <button className="text-button" onClick={() => setReloadKey((current) => current + 1)}>Retry</button>
          </div>
        )}
        {dashboardNotice && (
          <div className={`notice dashboard-notice${dashboardNotice.error ? " error" : ""}`} role="status">
            {dashboardNotice.error ? <WarningCircle size={18} /> : <CheckCircle size={18} />}
            <span>{dashboardNotice.text}</span>
          </div>
        )}

        {dashboardLoading && <p className="loading dashboard-loading" role="status">Refreshing your account...</p>}

        <div className="dashboard-grid">
          <section className="section" aria-labelledby="accounts-title">
            <div className="section-heading">
              <h2 id="accounts-title">Your accounts</h2>
              <p>Balances in Nickel's simulated ledger.</p>
            </div>
            {dashboard.accounts.length ? (
              <div className="account-list">
                {dashboard.accounts.map((account) => (
                  <article className="account-row" key={account.id}>
                    <div>
                      <strong>{account.name}</strong>
                      <span className="muted">{account.number} / {account.currency} / {account.status}</span>
                    </div>
                    <strong className="balance">{formatCurrency(account.balance_kobo, account.currency)}</strong>
                  </article>
                ))}
              </div>
            ) : <p className="empty">No accounts are available yet.</p>}
          </section>

          <section className="section" aria-labelledby="transactions-title">
            <div className="section-heading">
              <h2 id="transactions-title">Recent transactions</h2>
              <p>Recent entries from your Nickel accounts.</p>
            </div>
            {dashboard.transactions.length ? (
              <div className="activity-list">
                {dashboard.transactions.map((transaction) => (
                  <article className="activity-row" key={transaction.id}>
                    <div>
                      <strong>{transaction.description}</strong>
                      <span className="muted">{transaction.account_number} / {transaction.actor_type}</span>
                    </div>
                    <strong className={transaction.amount_kobo < 0 ? "amount negative" : "amount"}>
                      {formatCurrency(transaction.amount_kobo)}
                    </strong>
                    <time className="muted" dateTime={new Date(transaction.created_at * 1000).toISOString()}>
                      {formatDate(transaction.created_at)}
                    </time>
                  </article>
                ))}
              </div>
            ) : <p className="empty">Transactions will appear here.</p>}
          </section>

          <section className="section" aria-labelledby="agents-title">
            <div className="section-heading">
              <h2 id="agents-title">Agent access</h2>
              <p>Add Nickie's Descript Agent ID, then choose permissions. Nickel verifies signed proof, not a shared password.</p>
            </div>
            <form className="grant-form" onSubmit={(event) => void createGrant(event)}>
              <label className="field">
                Descript Agent ID
                <input value={agentId} onChange={(event) => setAgentId(event.target.value)} required />
              </label>
              <label className="field">
                Agent address (optional)
                <input value={agentAddress} onChange={(event) => setAgentAddress(event.target.value)} />
              </label>
              <fieldset className="scope-group">
                <legend>Permissions</legend>
                {agentScopes.map(([scope, label]) => (
                  <label className="check-field" key={scope}>
                    <input
                      type="checkbox"
                      checked={selectedScopes.includes(scope)}
                      onChange={(event) => setSelectedScopes((current) =>
                        event.target.checked
                          ? [...current, scope]
                          : current.filter((value) => value !== scope),
                      )}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </fieldset>
              <button className="button primary" type="submit" disabled={busyAction === "grant"}>
                {busyAction === "grant" ? "Saving permissions..." : "Connect agent"}
              </button>
            </form>
            {dashboard.grants.length ? (
              <div className="grant-list">
                {dashboard.grants.map((grant) => {
                  const revoked = grant.revoked_at !== null;
                  return (
                    <article className="grant-row" key={grant.id}>
                      <div>
                        <strong>{grant.agent_address || grant.agent_id}</strong>
                        <code className="agent-id">{grant.agent_id}</code>
                        <span className="muted">{grant.scopes.join(", ")}</span>
                        <span className={revoked ? "grant-status revoked" : "grant-status"}>
                          {revoked ? "Revoked" : "Active"}
                        </span>
                      </div>
                      {!revoked && (
                        <button
                          className="button quiet"
                          type="button"
                          disabled={busyAction === `revoke:${grant.id}`}
                          onClick={() => void revokeGrant(grant)}
                        >
                          {busyAction === `revoke:${grant.id}` ? "Revoking..." : "Revoke access"}
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : <p className="empty">No agents have been connected.</p>}
          </section>

          <section className="section" aria-labelledby="approvals-title">
            <div className="section-heading">
              <h2 id="approvals-title">Transfer approvals</h2>
              <p>Every agent-prepared transfer waits for your decision.</p>
            </div>
            {pendingApprovals.length ? (
              <div className="approval-list">
                {pendingApprovals.map((approval) => (
                  <article className="approval-row" key={approval.id}>
                    <div>
                      <strong>{formatCurrency(approval.amount_kobo)}</strong>
                      <span className="muted">{approval.description} / {approval.reference}</span>
                      <code className="agent-id">Source {approval.source_account_id} to {approval.destination_account_id}</code>
                    </div>
                    <div className="approval-actions">
                      <button
                        className="button primary"
                        type="button"
                        disabled={busyAction === `approve:${approval.id}`}
                        onClick={() => void runAction(
                          `approve:${approval.id}`,
                          `/api/v1/customer/approvals/${encodeURIComponent(approval.id)}/approve`,
                          "Transfer approved.",
                        )}
                      >
                        {busyAction === `approve:${approval.id}` ? "Approving..." : "Approve"}
                      </button>
                      <button
                        className="button quiet"
                        type="button"
                        disabled={busyAction === `reject:${approval.id}`}
                        onClick={() => void runAction(
                          `reject:${approval.id}`,
                          `/api/v1/customer/approvals/${encodeURIComponent(approval.id)}/reject`,
                          "Transfer rejected.",
                        )}
                      >
                        {busyAction === `reject:${approval.id}` ? "Rejecting..." : "Reject"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : <p className="empty">No transfers need your approval.</p>}
          </section>

          <section className="section" aria-labelledby="activity-title">
            <div className="section-heading">
              <h2 id="activity-title">Agent activity</h2>
              <p>Recent actions taken with your authorization.</p>
            </div>
            {dashboard.activity.length ? (
              <div className="activity-list">
                {dashboard.activity.map((entry) => (
                  <article className="activity-row" key={entry.id}>
                    <div>
                      <strong>{entry.operation.replaceAll("_", " ")}</strong>
                      <span className="muted">{entry.agent_id} / {entry.result}</span>
                    </div>
                    <time className="muted" dateTime={new Date(entry.created_at * 1000).toISOString()}>
                      {formatDate(entry.created_at, true)}
                    </time>
                  </article>
                ))}
              </div>
            ) : <p className="empty">Agent actions will appear here.</p>}
          </section>
        </div>
      </div>
    </main>
  );
}

export default App;
