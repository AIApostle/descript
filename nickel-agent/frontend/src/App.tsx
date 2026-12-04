import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import {
  ArrowUp,
  Bank,
  CheckCircle,
  Chats,
  CircleNotch,
  Copy,
  GearSix,
  Plus,
  SidebarSimple,
  Sparkle,
  WarningCircle,
  X,
} from "@phosphor-icons/react";

type ToolActivity = { tool: string; action: string };
type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolActivity[];
  activity?: string[];
};
type Conversation = {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
};
type AgentStatus = {
  state: "registered" | "configuration_required";
  agent_id: string;
  agent_address: string;
  error?: string;
};
type ChatResult = {
  message?: string;
  tool_calls?: ToolActivity[];
  history_saved?: boolean;
  warning?: string;
};
type NickieUser = { id: string; name: string; email: string };
type NickieAuthResponse = { access_token: string; user: NickieUser };

const API = import.meta.env.VITE_NICKEL_AGENT_API?.trim().replace(/\/+$/, "") ||
  (import.meta.env.DEV ? "http://localhost:8010" : "https://descript-1.onrender.com");
const THREADS_KEY = "nickie-conversations:";
const SESSION_KEY = "nickie-nickel-session";
const TENANT_KEY = "nickie-nickel-customer";
const ACCOUNT_TOKEN_KEY = "nickie-account-token";

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `thread-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createConversation(): Conversation {
  return { id: createId(), title: "New chat", messages: [], updatedAt: Date.now() };
}

function apiUrl(path: string) {
  if (!API) {
    throw new Error("Nickie API URL is not configured. Set VITE_NICKEL_AGENT_API in Vercel and redeploy.");
  }
  return `${API}${path}`;
}

function isConversation(value: unknown): value is Conversation {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<Conversation>;
  return (
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    Array.isArray(item.messages) &&
    typeof item.updatedAt === "number"
  );
}

function readableError(body: unknown, fallback: string) {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => item && typeof item === "object" && "msg" in item ? item.msg : null)
        .filter((item): item is string => typeof item === "string");
      if (messages.length) return messages.join("; ");
    }
  }
  return fallback;
}

function titleFromMessage(message: string) {
  const title = message.replace(/\s+/g, " ").trim();
  return title.length > 42 ? `${title.slice(0, 39)}...` : title;
}

async function readChatStream(
  response: Response,
  onAction: (message: string) => void,
): Promise<ChatResult> {
  if (!response.ok) {
    const body: unknown = await response.json();
    throw new Error(readableError(body, "Nickie could not complete this request."));
  }
  if (!response.body) throw new Error("Nickie returned an empty response stream.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: ChatResult | null = null;
  let streamError: Error | null = null;

  function readEvent(block: string) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) return;

    let event: { type?: string; message?: string; result?: ChatResult };
    try {
      event = JSON.parse(data) as typeof event;
    } catch {
      throw new Error("Nickie returned an invalid progress event.");
    }

    if (event.type === "action" && typeof event.message === "string") {
      onAction(event.message);
    } else if (event.type === "error") {
      streamError = new Error(event.message || "Nickie could not complete this request.");
    } else if (event.type === "complete" && event.result) {
      result = event.result;
    }
  }

  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";
    for (const block of blocks) readEvent(block);
    if (streamError) throw streamError;
    if (done) break;
  }
  if (buffer.trim()) readEvent(buffer);
  if (streamError) throw streamError;
  if (!result) throw new Error("Nickie closed the stream before finishing its reply. Please try again.");
  return result;
}

export default function App() {
  const [threads, setThreads] = useState<Conversation[]>([]);
  const [activeThreadId, setActiveThreadId] = useState("");
  const [threadsReady, setThreadsReady] = useState(false);
  const [tenantScope, setTenantScope] = useState("");
  const [nickieToken, setNickieToken] = useState(() => sessionStorage.getItem(ACCOUNT_TOKEN_KEY) ?? "");
  const [nickieUser, setNickieUser] = useState<NickieUser | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [accountMode, setAccountMode] = useState<"register" | "login">("register");
  const [accountName, setAccountName] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [storageWarning, setStorageWarning] = useState("");
  const [agentStatus, setAgentStatus] = useState<AgentStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [agentActions, setAgentActions] = useState<string[]>([]);
  const [agentSession, setAgentSession] = useState(() => sessionStorage.getItem(SESSION_KEY) ?? "");
  const [customerId, setCustomerId] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [identityCopied, setIdentityCopied] = useState(false);
  const [input, setInput] = useState("");
  const [sendingThreadId, setSendingThreadId] = useState("");
  const [chatError, setChatError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const settingsCloseRef = useRef<HTMLButtonElement>(null);

  const activeThread = useMemo(
    () => threads.find((thread) => thread.id === activeThreadId),
    [threads, activeThreadId],
  );
  const messages = activeThread?.messages ?? [];
  const isSending = sendingThreadId === activeThreadId;

  useEffect(() => {
    let cancelled = false;
    if (!nickieToken) {
      setNickieUser(null);
      setTenantScope("");
      setAccountReady(true);
      return () => {
        cancelled = true;
      };
    }
    if (!API) {
      sessionStorage.removeItem(ACCOUNT_TOKEN_KEY);
      setNickieToken("");
      setAccountError("Nickie API URL is not configured. Set VITE_NICKEL_AGENT_API in Vercel and redeploy.");
      setAccountReady(true);
      return () => {
        cancelled = true;
      };
    }
    setAccountReady(false);
    fetch(apiUrl("/api/v1/auth/me"), {
      headers: { Authorization: `Bearer ${nickieToken}` },
    })
      .then(async (response) => {
        const body: unknown = await response.json();
        if (!response.ok) throw new Error(readableError(body, "Your Nickie session has expired."));
        const user = (body as { user?: NickieUser }).user;
        if (!user || typeof user.id !== "string") throw new Error("Nickie returned an invalid account.");
        return user;
      })
      .then((user) => {
        if (!cancelled) {
          setNickieUser(user);
          setTenantScope(user.id);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          sessionStorage.removeItem(ACCOUNT_TOKEN_KEY);
          setNickieToken("");
          setNickieUser(null);
          setTenantScope("");
          setAccountError(error instanceof Error ? error.message : "Your Nickie session has expired.");
        }
      })
      .finally(() => {
        if (!cancelled) setAccountReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [nickieToken]);

  useEffect(() => {
    let cancelled = false;
    if (!tenantScope || !nickieToken) {
      setThreads([]);
      setActiveThreadId("");
      setThreadsReady(true);
      return () => {
        cancelled = true;
      };
    }
    setThreadsReady(false);
    let restored: Conversation[] = [];
    try {
      const saved = localStorage.getItem(`${THREADS_KEY}${tenantScope}`);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) restored = parsed.filter(isConversation);
      }
    } catch {
      setStorageWarning("Saved chats could not be read. Nickie will start a new conversation.");
    }
    const cached = restored;
    const applyThreads = (next: Conversation[]) => {
      if (cancelled) return;
      const threadsToShow = next.length ? next : [createConversation()];
      setThreads(threadsToShow);
      setActiveThreadId(threadsToShow[0].id);
      setThreadsReady(true);
    };

    fetch(apiUrl("/api/v1/agent/conversations"), {
      headers: { Authorization: `Bearer ${nickieToken}` },
    })
      .then(async (response) => {
        const body: unknown = await response.json();
        if (!response.ok) throw new Error(readableError(body, "Conversation history could not be loaded."));
        const items = (body as { conversations?: Array<{ id: string; title: string; updated_at: string }> }).conversations;
        if (!Array.isArray(items)) throw new Error("Nickie returned invalid conversation history.");
        const fromCache = new Map(cached.map((thread) => [thread.id, thread]));
        return items.map((item) => ({
          id: item.id,
          title: item.title,
          messages: fromCache.get(item.id)?.messages ?? [],
          updatedAt: Date.parse(item.updated_at) || Date.now(),
        }));
      })
      .then(applyThreads)
      .catch((error) => {
        if (!cancelled) {
          setStorageWarning(error instanceof Error ? error.message : "Conversation history could not be loaded.");
          applyThreads(cached);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [tenantScope, nickieToken]);

  useEffect(() => {
    if (!threadsReady || !tenantScope) return;
    try {
      localStorage.setItem(`${THREADS_KEY}${tenantScope}`, JSON.stringify(threads));
    } catch {
      setStorageWarning("Nickie could not save this chat in this browser.");
    }
  }, [threads, threadsReady, tenantScope]);

  useEffect(() => {
    if (!nickieToken || !activeThreadId || sendingThreadId === activeThreadId) return;
    let cancelled = false;
    fetch(apiUrl(`/api/v1/agent/conversations/${encodeURIComponent(activeThreadId)}`), {
      headers: { Authorization: `Bearer ${nickieToken}` },
    })
      .then(async (response) => {
        if (response.status === 404) return null;
        const body: unknown = await response.json();
        if (!response.ok) throw new Error(readableError(body, "Conversation could not be loaded."));
        return body as { messages?: ChatMessage[] };
      })
      .then((result) => {
        if (!cancelled && result && Array.isArray(result.messages)) {
          setThreads((current) =>
            current.map((thread) => thread.id === activeThreadId
              ? { ...thread, messages: result.messages! }
              : thread),
          );
        }
      })
      .catch((error) => {
        if (!cancelled) setStorageWarning(error instanceof Error ? error.message : "Conversation could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [nickieToken, activeThreadId, sendingThreadId]);

  useEffect(() => {
    if (!API) {
      setAgentStatus({
        state: "configuration_required",
        agent_id: "",
        agent_address: "",
        error: "Nickie API URL is not configured.",
      });
      return;
    }
    let cancelled = false;
    fetch(apiUrl("/api/v1/agent/status"))
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(readableError(body, "Nickie status is unavailable."));
        return body as AgentStatus;
      })
      .then((status) => {
        if (!cancelled) setAgentStatus(status);
      })
      .catch(() => {
        if (!cancelled) {
          setAgentStatus({
            state: "configuration_required",
            agent_id: "",
            agent_address: "",
            error: "Agent service unavailable",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isSending, agentActions]);

  useEffect(() => {
    if (!settingsOpen) return;
    settingsCloseRef.current?.focus();
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setSettingsOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [settingsOpen]);

  function startNewChat() {
    const thread = createConversation();
    setThreads((current) => [thread, ...current]);
    setActiveThreadId(thread.id);
    setInput("");
    setChatError("");
    setSidebarOpen(false);
    composerRef.current?.focus();
  }

  function selectThread(threadId: string) {
    setActiveThreadId(threadId);
    setInput("");
    setChatError("");
    setSidebarOpen(false);
  }

  async function authenticate() {
    setAuthLoading(true);
    setAuthError("");
    try {
      const response = await fetch(apiUrl("/api/v1/agent/authenticate"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customer_id: customerId.trim() || null }),
      });
      const body: unknown = await response.json();
      if (!response.ok) throw new Error(readableError(body, "Nickel authentication failed."));
      const result = body as { sessions?: Array<{ access_token?: string; customer_id?: string }> };
      const session = result.sessions?.[0]?.access_token;
      const customer = result.sessions?.[0]?.customer_id;
      if (!session || !customer) throw new Error("Nickel did not issue a customer-scoped agent session.");
      sessionStorage.setItem(SESSION_KEY, session);
      sessionStorage.setItem(TENANT_KEY, customer);
      setThreads([]);
      setActiveThreadId("");
      setThreadsReady(false);
      setAgentSession(session);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Nickel authentication failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  function disconnect() {
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(TENANT_KEY);
    setThreads([]);
    setActiveThreadId("");
    setThreadsReady(false);
    setAgentSession("");
    setAuthError("");
  }

  async function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAccountLoading(true);
    setAccountError("");
    try {
      const response = await fetch(apiUrl(
        accountMode === "register" ? "/api/v1/auth/register" : "/api/v1/auth/login",
      ), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(accountMode === "register" ? { name: accountName } : {}),
          email: accountEmail,
          password: accountPassword,
        }),
      });
      const body: unknown = await response.json();
      if (!response.ok) throw new Error(readableError(body, "Could not sign in to Nickie."));
      const result = body as NickieAuthResponse;
      if (!result.access_token || !result.user?.id) throw new Error("Nickie returned an invalid account session.");
      sessionStorage.setItem(ACCOUNT_TOKEN_KEY, result.access_token);
      setNickieUser(result.user);
      setNickieToken(result.access_token);
      setTenantScope(result.user.id);
      setThreads([]);
      setActiveThreadId("");
      setThreadsReady(false);
      setAccountPassword("");
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Could not sign in to Nickie.");
    } finally {
      setAccountLoading(false);
    }
  }

  function signOutAccount() {
    sessionStorage.removeItem(ACCOUNT_TOKEN_KEY);
    setNickieToken("");
    setNickieUser(null);
    setTenantScope("");
    setThreads([]);
    setActiveThreadId("");
    setThreadsReady(false);
    disconnect();
  }

  async function sendMessage(rawMessage: string, retry = false) {
    const message = rawMessage.trim();
    const threadId = activeThreadId;
    if (!message || !threadId || sendingThreadId) return;
    setChatError("");
    setAgentActions([]);
    setInput("");
    setSendingThreadId(threadId);
    if (!retry) {
      setThreads((current) =>
        current.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                title: thread.messages.length ? thread.title : titleFromMessage(message),
                messages: [...thread.messages, { role: "user", content: message }],
                updatedAt: Date.now(),
              }
            : thread,
        ),
      );
    }

    try {
      const response = await fetch(apiUrl("/api/v1/agent/chat"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${nickieToken}`,
        },
        body: JSON.stringify({
          message,
          conversation_id: threadId,
          agent_session: agentSession || null,
        }),
      });
      const actions: string[] = [];
      const result = await readChatStream(response, (action) => {
        actions.push(action);
        setAgentActions([...actions]);
      });
      if (typeof result.message !== "string" || !result.message) {
        throw new Error("Nickie returned an empty response.");
      }
      const assistantMessage = result.message;
      setThreads((current) =>
        current.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                messages: [
                  ...thread.messages,
                  {
                    role: "assistant",
                    content: assistantMessage,
                    toolCalls: Array.isArray(result.tool_calls) ? result.tool_calls : [],
                    activity: actions,
                  },
                ],
                updatedAt: Date.now(),
              }
            : thread,
        ),
      );
      if (result.warning) setStorageWarning(result.warning);
    } catch (error) {
      setChatError(error instanceof Error ? error.message : "Nickie could not complete this request.");
    } finally {
      setSendingThreadId("");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  }

  const hasMessages = messages.length > 0;
  const connected = Boolean(agentSession);

  if (!accountReady) {
    return <main className="account-page"><p className="account-loading">Loading your Nickie account...</p></main>;
  }

  if (!nickieUser) {
    return (
      <main className="account-page">
        <section className="account-card" aria-labelledby="account-title">
          <a className="brand account-brand" href={import.meta.env.BASE_URL} aria-label="Nickie home">
            <span className="brand-mark">N</span>
            <span>nickie</span>
          </a>
          <p className="account-eyebrow">YOUR FINANCIAL AGENT</p>
          <h1 id="account-title">{accountMode === "register" ? "Create your Nickie account" : "Welcome back"}</h1>
          <p className="account-intro">
            Sign in to keep your conversations private and available across sessions.
            Nickel banking access is connected separately.
          </p>
          {!API && (
            <p className="account-error" role="alert">
              Nickie server URL is not set. Add VITE_NICKEL_AGENT_API to the Vercel project settings and redeploy.
            </p>
          )}
          {accountError && <p className="account-error" role="alert">{accountError}</p>}
          <form className="account-form" onSubmit={(event) => void submitAccount(event)}>
            {accountMode === "register" && (
              <label>
                Name
                <input
                  autoComplete="name"
                  value={accountName}
                  onChange={(event) => setAccountName(event.target.value)}
                  maxLength={120}
                  required
                />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                value={accountEmail}
                onChange={(event) => setAccountEmail(event.target.value)}
                maxLength={254}
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete={accountMode === "register" ? "new-password" : "current-password"}
                value={accountPassword}
                onChange={(event) => setAccountPassword(event.target.value)}
                minLength={accountMode === "register" ? 10 : 1}
                maxLength={256}
                required
              />
              {accountMode === "register" && <small>Use at least 10 characters.</small>}
            </label>
            <button className="account-submit" type="submit" disabled={accountLoading || !API}>
              {accountLoading
                ? "Please wait..."
                : accountMode === "register" ? "Create account" : "Sign in"}
            </button>
          </form>
          <p className="account-switch">
            {accountMode === "register" ? "Already have an account?" : "New to Nickie?"}
            <button
              type="button"
              onClick={() => {
                setAccountMode(accountMode === "register" ? "login" : "register");
                setAccountError("");
              }}
            >
              {accountMode === "register" ? "Sign in" : "Create an account"}
            </button>
          </p>
          <p className="account-attribution">
            <img src={`${import.meta.env.BASE_URL}descript-logo.png`} alt="" />
            Agent identity secured by Descript
          </p>
        </section>
      </main>
    );
  }

  return (
    <div className="workspace">
      {sidebarOpen && <button className="sidebar-backdrop" aria-label="Close conversation menu" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar${sidebarOpen ? " sidebar-open" : ""}`}>
        <div className="sidebar-top">
          <a className="brand" href={import.meta.env.BASE_URL} aria-label="Nickie home">
            <span className="brand-mark">N</span>
            <span>nickie</span>
          </a>
          <button className="icon-button sidebar-close" aria-label="Close conversation menu" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <button className="new-chat-button" onClick={startNewChat}>
          <Plus size={18} weight="bold" />
          New chat
        </button>

        <div className="history-heading apps-heading">Registered apps</div>
        <button
          className="registered-app"
          onClick={() => setSettingsOpen(true)}
          aria-label="Nickel connection settings"
        >
          <span className="registered-app-icon"><Bank size={17} /></span>
          <span className="registered-app-copy">
            <strong>Nickel</strong>
            <small>{connected ? "Connected" : "Set up connection"}</small>
          </span>
          <span className={`app-status${connected ? " app-status-connected" : ""}`}>
            {connected ? <CheckCircle size={16} weight="fill" /> : <GearSix size={16} />}
          </span>
        </button>

        <div className="history-heading">Past conversations</div>
        <nav className="conversation-list" aria-label="Recent conversations">
          {threads.map((thread) => (
            <button
              className={`conversation-link${thread.id === activeThreadId ? " conversation-active" : ""}`}
              key={thread.id}
              onClick={() => selectThread(thread.id)}
              title={thread.title}
            >
              <Chats size={17} />
              <span>{thread.title}</span>
            </button>
          ))}
          {!threadsReady && <div className="history-loading">Loading conversations</div>}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-footer">
            <img src={`${import.meta.env.BASE_URL}descript-logo.png`} alt="" />
            <span>Identity secured by Descript</span>
          </div>
          <div className="account-footer">
            <span title={nickieUser.email}>{nickieUser.name}</span>
            <button className="text-button" onClick={signOutAccount}>Sign out</button>
          </div>
        </div>
      </aside>

      <main className="chat-main">
        <header className="topbar">
          <div className="topbar-leading">
            <button className="icon-button sidebar-toggle" aria-label="Open conversation menu" onClick={() => setSidebarOpen(true)}>
              <SidebarSimple size={20} />
            </button>
            <div className="mobile-brand">
              <span className="brand-mark">N</span>
              <strong>Nickie</strong>
            </div>
            <span className="chat-title">{activeThread?.title ?? "New chat"}</span>
          </div>
          <div className="topbar-actions">
            <button
              className="icon-button settings-button"
              aria-label="Open settings"
              title="Settings"
              onClick={() => setSettingsOpen(true)}
            >
              <GearSix size={19} />
            </button>
          </div>
        </header>

        <div className="chat-scroll-area">
          {authError && (
            <div className="notice-banner auth-notice" role="alert">
              <WarningCircle size={19} />
              <p>{authError}</p>
              <button className="icon-button" aria-label="Dismiss error" onClick={() => setAuthError("")}><X size={16} /></button>
            </div>
          )}
          {storageWarning && (
            <div className="notice-banner auth-notice" role="status">
              <WarningCircle size={19} />
              <p>{storageWarning}</p>
            </div>
          )}
          {!hasMessages ? (
            <section className="welcome" aria-labelledby="welcome-title">
              <div className="welcome-icon"><Sparkle size={21} weight="fill" /></div>
              <h1 id="welcome-title">How can I help?</h1>
              <p className="welcome-copy">Ask Nickie about your Nickel account or finances.</p>
              <button
                className="welcome-prompt"
                onClick={() => void sendMessage("Open a Nickel bank account for my Descript agent identity.")}
              >
                Open Nickie's Nickel account
                <ArrowUp size={15} />
              </button>
            </section>
          ) : (
            <section className="messages" aria-live="polite" aria-label="Conversation">
              {messages.map((message, index) => (
                <article className={`message message-${message.role}`} key={`${activeThreadId}-${index}`}>
                  <div className="message-label">
                    {message.role === "assistant" ? <span className="assistant-avatar">N</span> : <span className="user-avatar">You</span>}
                    <strong>{message.role === "assistant" ? "Nickie" : "You"}</strong>
                  </div>
                  <div className="message-content">{message.content}</div>
                  {message.toolCalls && message.toolCalls.length > 0 && (
                    <div className="tool-activity-list" aria-label="Agent actions">
                      {message.toolCalls.map((activity, activityIndex) => (
                        <span className="tool-activity" key={`${activity.tool}-${activityIndex}`}>
                          <CheckCircle size={15} weight="fill" />
                          {activity.tool}: {activity.action}
                        </span>
                      ))}
                    </div>
                  )}
                  {message.activity && message.activity.length > 0 && (
                    <ol className="agent-action-list" aria-label="Nickie action log">
                      {message.activity.map((action, actionIndex) => (
                        <li key={`${action}-${actionIndex}`}>
                          <CheckCircle size={15} weight="fill" />
                          {action}
                        </li>
                      ))}
                    </ol>
                  )}
                </article>
              ))}
              {isSending && (
                <article className="message message-assistant">
                  <div className="message-label"><span className="assistant-avatar">N</span><strong>Nickie</strong></div>
                  <div className="thinking-state"><span /><span /><span />Nickie is working</div>
                  {agentActions.length > 0 && (
                    <ol className="agent-action-list live-action-list" aria-label="Nickie actions in progress">
                      {agentActions.map((action, actionIndex) => (
                        <li key={`${action}-${actionIndex}`}>
                          <CircleNotch className="spin" size={15} />
                          {action}
                        </li>
                      ))}
                    </ol>
                  )}
                </article>
              )}
              {chatError && (
                <div className="chat-error" role="alert">
                  <WarningCircle size={17} />
                  <span>{chatError}</span>
                  <button className="text-button" onClick={() => void sendMessage(messages[messages.length - 1]?.content ?? "", true)}>Try again</button>
                </div>
              )}
              <div ref={endRef} />
            </section>
          )}
        </div>

        <div className="composer-region">
          <form className="composer" onSubmit={handleSubmit}>
            <textarea
              ref={composerRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder="Message Nickie..."
              aria-label="Message Nickie"
              rows={1}
            />
            <button
              className="send-button"
              type="submit"
              aria-label="Send message"
              disabled={!input.trim() || isSending}
            >
              {isSending ? <CircleNotch className="spin" size={18} /> : <ArrowUp size={19} weight="bold" />}
            </button>
          </form>
          <p className="composer-note">Nickie can make mistakes. Every customer transfer requires your approval.</p>
        </div>
      </main>
      {settingsOpen && (
        <div
          className="settings-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSettingsOpen(false);
          }}
        >
          <section className="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title">
            <header className="settings-header">
              <div>
                <h2 id="settings-title">Settings</h2>
                <p>Nickie identity and Nickel access</p>
              </div>
              <button
                ref={settingsCloseRef}
                className="icon-button"
                aria-label="Close settings"
                onClick={() => setSettingsOpen(false)}
              >
                <X size={19} />
              </button>
            </header>

            <section className="settings-section" aria-labelledby="identity-title">
              <h3 id="identity-title">Descript agent identity</h3>
              <p className="settings-copy">
                Use this public identity when adding Nickie in Nickel. Private signing keys stay on the Nickie API.
              </p>
              <div className="settings-value">
                <span>Agent ID</span>
                <div>
                  <code>{agentStatus?.agent_id || "Not configured"}</code>
                  {agentStatus?.agent_id && (
                    <button
                      type="button"
                      className="copy-identity"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(agentStatus.agent_id);
                          setIdentityCopied(true);
                          window.setTimeout(() => setIdentityCopied(false), 1500);
                        } catch {
                          setAuthError("Could not copy the agent ID. Select and copy it instead.");
                        }
                      }}
                    >
                      <Copy size={15} /> {identityCopied ? "Copied" : "Copy"}
                    </button>
                  )}
                </div>
              </div>
              <div className="settings-value">
                <span>Agent address</span>
                <code>{agentStatus?.agent_address || "Not configured"}</code>
              </div>
              {agentStatus?.state === "configuration_required" && (
                <p className="settings-warning" role="status">
                  {agentStatus.error || "Set the Descript agent identity on the backend host."}
                  {" "}Never enter a private key or bank password here.
                </p>
              )}
              <p className="settings-copy">
                Nickel verifies signed Descript proof and customer-approved permissions. No agent bank password is used.
              </p>
              <p className="settings-copy">
                To configure the connection, set NICKEL_API_URL, DESCRIPT_AGENT_ID, and DESCRIPT_AGENT_ADDRESS on the Nickie API. Store DESCRIPT_AGENT_PRIVATE_KEY only in backend secrets.
              </p>
            </section>

            <section className="settings-section" aria-labelledby="nickel-title">
              <h3 id="nickel-title">Nickel connection</h3>
              <p className="settings-copy">
                {connected
                  ? `Connected to Nickel${sessionStorage.getItem(TENANT_KEY) ? ` for customer ${sessionStorage.getItem(TENANT_KEY)}` : ""}.`
                  : "Connect an existing Nickel customer grant to let Nickie manage authorized finances."}
              </p>
              {!connected && (
                <label className="settings-field" htmlFor="settings-customer-id">
                  Nickel customer ID
                  <input
                    id="settings-customer-id"
                    value={customerId}
                    onChange={(event) => setCustomerId(event.target.value)}
                    placeholder="Optional, for multiple customer grants"
                  />
                </label>
              )}
              {authError && <p className="settings-error" role="alert">{authError}</p>}
              <button
                className={connected ? "settings-disconnect" : "settings-connect"}
                onClick={connected ? disconnect : authenticate}
                disabled={authLoading || !agentStatus?.agent_id}
              >
                {authLoading ? "Connecting..." : connected ? "Disconnect Nickel" : "Authenticate with Nickel"}
              </button>
            </section>
          </section>
        </div>
      )}
    </div>
  );
}
