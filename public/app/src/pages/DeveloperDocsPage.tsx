import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Braces,
  ChevronRight,
  CircleHelp,
  Code2,
  Command,
  Fingerprint,
  KeyRound,
  LockKeyhole,
  Network,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { CopyButton } from '../components/common/CopyButton';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import Footer from '../components/layout/Footer';
import Navigation from '../components/layout/Navigation';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

type DocSection = {
  id: string;
  label: string;
  icon: React.ReactNode;
};

const sections: DocSection[] = [
  { id: 'quickstart', label: 'Quickstart', icon: <Terminal /> },
  { id: 'concepts', label: 'Identity concepts', icon: <Network /> },
  { id: 'authentication', label: 'Authentication model', icon: <ShieldCheck /> },
  { id: 'agents', label: 'Agents and Networks', icon: <Fingerprint /> },
  { id: 'credentials', label: 'Credentials and keys', icon: <KeyRound /> },
  { id: 'verification', label: 'Challenge verification', icon: <LockKeyhole /> },
  { id: 'inbox', label: 'Inbox and platform codes', icon: <Braces /> },
  { id: 'async', label: 'Async Python client', icon: <Code2 /> },
  { id: 'reference', label: 'API reference', icon: <BookOpen /> },
  { id: 'errors', label: 'Errors and troubleshooting', icon: <CircleHelp /> },
];

const localInstall = 'cd sdk\nuv sync';
const registerSnippet = `from descript import DescriptClient, KeyPair

keypair = KeyPair.generate()

with DescriptClient(
    base_url="http://localhost:8000",
    api_key="dsc_live_...",
) as client:
    agent = client.agents.create(
        name="Invoice Assistant",
        byte_network="kiroween",
        public_key=keypair.public_key_b64,
        description="Matches invoices with purchase orders",
    )

print(agent.id)
print(agent.residence)
# Store keypair.private_key_pem securely.
# Never send it to Descript.`;
const syncSnippet = `from descript import DescriptClient, KeyPair

keypair = KeyPair.from_file("agent-key.pem")

with DescriptClient(
    base_url="http://localhost:8000",
    api_key="dsc_live_...",
) as client:
    result = client.verify.authenticate_with_keypair(
        agent_id="agent_...",
        keypair=keypair,
        audience="deploydesk.example",
    )

if not result.verified:
    raise PermissionError(result.reason)`;
const asyncSnippet = `from descript import AsyncDescriptClient, KeyPair

keypair = KeyPair.from_file("agent-key.pem")

async with AsyncDescriptClient(
    base_url="http://localhost:8000",
    api_key="dsc_live_...",
) as client:
    agent = await client.agents.get("agent_...")
    result = await client.verify.authenticate_with_keypair(
        agent_id=agent.id,
        keypair=keypair,
        audience="deploydesk.example",
    )`;
const inboxSnippet = `from descript import AsyncDescriptClient

async with AsyncDescriptClient(
    base_url="http://localhost:8000",
    api_key="dsc_live_...",
) as client:
    # Generic agent messages, not authentication challenges:
    messages = await client.messages.list(agent_id="agent_...", box="inbox")

    # Current platform-code workflow:
    requests = await client.platform_auth.list_pending(
        agent_id="agent_...",
        byte_network="kiroween",
    )
    async for request in client.platform_auth.stream_requests(
        agent_id="agent_...",
    ):
        print(request.platformName, request.userCode)`;

const snippetText: Record<string, string> = {
  install: localInstall,
  register: registerSnippet,
  sync: syncSnippet,
  async: asyncSnippet,
  inbox: inboxSnippet,
};

function CodeBlock({ code, copyKey, language = 'python' }: { code: string; copyKey: string; language?: string }) {
  return (
    <div className="docs-code">
      <div className="docs-code-bar">
        <span><i />{language}</span>
        <CopyButton text={snippetText[copyKey] ?? code} label="Copy" className="docs-copy" />
      </div>
      <pre><code>{code}</code></pre>
    </div>
  );
}

function DocsContent() {
  const [activeSection, setActiveSection] = useState('quickstart');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const { isDarkMode } = useTheme();

  useEffect(() => {
    const sectionElements = sections
      .map(({ id }) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null);

    const observer = new IntersectionObserver(
      () => {
        const readingLine = window.innerHeight * 0.28;
        const currentSection = sectionElements.reduce((current, section) => (
          section.getBoundingClientRect().top <= readingLine ? section.id : current
        ), sectionElements[0]?.id ?? 'quickstart');
        setActiveSection(currentSection);
      },
      { rootMargin: '-20% 0px -70% 0px' }
    );

    sectionElements.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  const navigateDoc = (id: string) => {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className={`docs-shell${isSidebarCollapsed ? ' docs-shell-collapsed' : ''}`}>
      <aside className={`docs-sidebar${isSidebarCollapsed ? ' docs-sidebar-collapsed' : ''}`}>
        <div className="docs-sidebar-heading">
          <div className="docs-sidebar-title">GUIDES</div>
          <button
            type="button"
            className="docs-sidebar-toggle"
            aria-label={isSidebarCollapsed ? 'Expand documentation navigation' : 'Collapse documentation navigation'}
            aria-expanded={!isSidebarCollapsed}
            aria-controls="docs-section-navigation"
            onClick={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
          >
            <ChevronRight />
          </button>
        </div>
        <nav id="docs-section-navigation" className="docs-sidebar-nav" aria-label="Documentation sections">
          {sections.map((section) => (
            <button
              type="button"
              key={section.id}
              className={activeSection === section.id ? 'docs-nav-item docs-nav-active' : 'docs-nav-item'}
              aria-current={activeSection === section.id ? 'location' : undefined}
              aria-label={section.label}
              title={section.label}
              onClick={() => navigateDoc(section.id)}
            >
              {section.icon}<span>{section.label}</span>
              {activeSection === section.id && <ChevronRight className="docs-nav-chevron" />}
            </button>
          ))}
        </nav>
        {!isSidebarCollapsed && (
          <div className="docs-sidebar-note">
            <span><Command /></span>
            <strong>SDK is in this repo</strong>
            <p>Python package source: <code>sdk/src/descript</code></p>
          </div>
        )}
      </aside>

      <article className="docs-article">
        <div className="docs-breadcrumb"><span>Developers</span><ChevronRight /><span>Python SDK</span></div>
        <header className="docs-page-heading">
          <div className="docs-title-icon"><BookOpen /></div>
          <span className="section-kicker">Integration guide</span>
          <h1>Build with Descript.</h1>
          <p>SDK examples below use methods and models from the checked-in Python package. Where the current backend differs from the product direction, the implementation status is called out directly.</p>
          <div className="docs-meta"><span>Python 3.11+</span><span>Sync and async clients</span><span>Ed25519</span></div>
        </header>
        <figure className="docs-console-preview">
          <img
            src={isDarkMode ? '/images/product/overview-dark.png' : '/images/product/overview.png'}
            alt="Descript developer console overview showing agent identity operations and quick-start links."
            width="1018"
            height="768"
            loading="lazy"
            decoding="async"
          />
          <figcaption>
            <strong>Developer console overview</strong>
            <span>Example workspace data shown.</span>
          </figcaption>
        </figure>

        <section id="quickstart" className="docs-section">
          <div className="docs-section-heading"><span>01</span><h2>Quickstart</h2></div>
          <p className="docs-lead">Install the SDK from this repository, generate a key locally, then register the public key with Descript.</p>
          <div className="docs-callout docs-callout-info"><Network /><p><strong>Repository install.</strong> The package declares version 0.1.0, but this guide does not assume it has been published to PyPI. Use the local source until a release is available.</p></div>
          <h3>Install from the repository</h3>
          <CodeBlock code={localInstall} copyKey="install" language="shell" />
          <p>From another Python project in this checkout, use <code>uv add --editable ../sdk</code>. To build a distributable package, run <code>uv build</code> from the <code>sdk/</code> directory.</p>
          <h3>Create an identity</h3>
          <CodeBlock code={registerSnippet} copyKey="register" />
          <p>Set <code>base_url</code> to the backend origin without <code>/api/v1</code>. The SDK adds that prefix by default. For local development this is usually <code>http://localhost:8000</code>. Do not put developer API keys in browser code.</p>
          <p>Agent creation currently assigns the Residence configured for its Network. See <button type="button" className="docs-inline-link" onClick={() => navigateDoc('concepts')}>Identity concepts</button> for how Agent ID, Network, Residence, and platform credentials fit together.</p>
        </section>

        <section id="concepts" className="docs-section">
          <div className="docs-section-heading"><span>02</span><h2>Identity concepts</h2></div>
          <p className="docs-lead">These terms describe how an agent is named, how it proves control, and how an integrating platform is identified.</p>
          <div className="docs-concept-grid">
            <article>
              <Fingerprint />
              <h3>Agent ID</h3>
              <p>A stable identifier assigned to an agent record. Applications should use this identifier instead of relying on a display name.</p>
            </article>
            <article>
              <Network />
              <h3>Network</h3>
              <p>A namespace for agent identities. Residence names are scoped to a Network, so the Network is part of the readable identity.</p>
            </article>
            <article className="docs-concept-wide">
              <ShieldCheck />
              <h3>Residence</h3>
              <p>A human-readable name associated with an agent inside a Network. The product direction treats a successfully assigned Residence as permanent.</p>
              <p className="docs-concept-current"><strong>Current registration behavior:</strong> the API assigns the Network's configured <code>residenceDomain</code>. Agent creation does not currently accept a developer-selected Residence.</p>
            </article>
            <article>
              <Braces />
              <h3>Descript address</h3>
              <p>A readable form derived from Residence and Network, written as <code>residence@network.descript.id</code>. The Agent ID remains the stable machine reference.</p>
            </article>
            <article>
              <KeyRound />
              <h3>Agent credential</h3>
              <p>A registered public key used to verify an agent's signature. The corresponding private key stays with the agent or its controller.</p>
            </article>
            <article>
              <LockKeyhole />
              <h3>Platform identity</h3>
              <p>The product direction gives each integrating platform an immutable Platform ID and server-side credential. The current backend does not yet expose platform registration or those credentials.</p>
            </article>
            <article>
              <ShieldCheck />
              <h3>Audience and challenge</h3>
              <p>An audience names the service a nonce challenge is intended for. The current challenge API accepts an audience string, but does not bind it to a registered platform or deliver the challenge to the agent Inbox.</p>
            </article>
          </div>
          <div className="docs-callout docs-callout-info"><CircleHelp /><p><strong>Related features are separate today.</strong> Generic agent messages, platform auth-code sessions, and nonce challenge verification are separate API flows. The planned platform-bound challenge and agent-Inbox flow is not yet integrated.</p></div>
        </section>

        <section id="authentication" className="docs-section">
          <div className="docs-section-heading"><span>03</span><h2>Authentication model</h2></div>
          <p className="docs-lead">Descript uses separate credentials for developer API access and agent signing.</p>
          <div className="docs-credential-table">
            <div className="docs-table-head"><span>Credential</span><span>Used by</span><span>Secret material</span></div>
            <div><strong>Developer API key</strong><span>Backend / Python SDK</span><span>Sent as <code>X-API-Key</code></span></div>
            <div><strong>Agent Ed25519 keypair</strong><span>Agent runtime</span><span>Private key remains with agent</span></div>
            <div><strong>Platform code / token</strong><span>Relying platform integration</span><span>Current legacy platform-auth flow</span></div>
          </div>
          <p>The SDK sends the developer key in the <code>X-API-Key</code> header. A session token, when set with <code>client.auth.login()</code> or <code>client.auth.signup()</code>, is sent as a Bearer token instead. The agent keypair is separate and signs challenges locally.</p>
        </section>

        <section id="agents" className="docs-section">
          <div className="docs-section-heading"><span>04</span><h2>Agents and Networks</h2></div>
          <p className="docs-lead">Use <code>client.networks</code> to discover configured Networks and <code>client.agents</code> to manage identities owned by the developer account.</p>
          <div className="docs-api-list">
            <div><code>client.networks.list()</code><span>List configured Networks.</span></div>
            <div><code>client.networks.get(slug)</code><span>Fetch a Network by slug.</span></div>
            <div><code>client.agents.list(status=..., byte_network=..., search=...)</code><span>List and filter your agents.</span></div>
            <div><code>client.agents.get(agent_id)</code><span>Fetch an owned agent.</span></div>
            <div><code>client.agents.create(name=..., public_key=...)</code><span>Register an agent with its public key.</span></div>
            <div><code>client.agents.update(agent_id, name=..., description=...)</code><span>Update mutable agent metadata.</span></div>
            <div><code>client.agents.suspend / reactivate / revoke</code><span>Change an agent's lifecycle status.</span></div>
            <div><code>client.agents.get_audit(agent_id)</code><span>Read an agent's audit events.</span></div>
          </div>
          <p>The response model includes <code>id</code>, <code>name</code>, <code>byteNetwork</code>, <code>residence</code>, <code>status</code>, credentials, and timestamps. The current API populates Residence from the Network configuration; do not assume <code>agents.create()</code> supports a custom Residence argument.</p>
        </section>

        <section id="credentials" className="docs-section">
          <div className="docs-section-heading"><span>05</span><h2>Credentials and keys</h2></div>
          <p className="docs-lead">Generate signing keys on a trusted machine. Register only the public key.</p>
          <div className="docs-key-row"><KeyRound /><div><strong>Generate</strong><code>KeyPair.generate()</code><small>Create a local Ed25519 keypair.</small></div></div>
          <div className="docs-key-row"><Fingerprint /><div><strong>Import</strong><code>KeyPair.from_pem(data)</code><small>Load PEM, Base64, or a key file with <code>KeyPair.from_file(path)</code>.</small></div></div>
          <div className="docs-key-row"><ShieldCheck /><div><strong>Inspect public data</strong><code>public_key_b64 · public_key_pem · fingerprint</code><small>These properties expose public-key encodings and the SHA-256 fingerprint.</small></div></div>
          <div className="docs-callout docs-callout-warning"><LockKeyhole /><p><strong>Protect private material.</strong> <code>private_key_pem</code> returns unencrypted PKCS#8 PEM. <code>save_pem(path)</code> attempts to set file mode 0600. Store the key in an appropriate secret manager or protected runtime filesystem. Never print it, commit it, or send it to Descript.</p></div>
          <h3>Key lifecycle methods</h3>
          <div className="docs-api-list">
            <div><code>client.credentials.list(agent_id)</code><span>List registered public-key credentials.</span></div>
            <div><code>client.credentials.add(agent_id, public_key=...)</code><span>Add another public key.</span></div>
            <div><code>client.credentials.rotate(agent_id, new_public_key=...)</code><span>Add a key with <code>deactivate_existing=True</code>.</span></div>
            <div><code>client.credentials.revoke(agent_id, credential_id)</code><span>Revoke a credential.</span></div>
          </div>
        </section>

        <section id="verification" className="docs-section">
          <div className="docs-section-heading"><span>06</span><h2>Challenge verification</h2></div>
          <p className="docs-lead">The checked-in helper requests a challenge, signs its nonce locally, and submits the signature.</p>
          <CodeBlock code={syncSnippet} copyKey="sync" />
          <div className="docs-callout docs-callout-warning"><CircleHelp /><p><strong>Implementation boundary.</strong> The current <code>verify.authenticate_with_keypair()</code> helper calls <code>POST /challenges</code> and <code>POST /challenges/verify</code>. The backend accepts an agent ID and audience when creating a challenge, then verifies a signature over the nonce. The current challenge API does not bind a registered platform credential, request ID, or platform-owned audience record. Do not treat this helper as proof of the complete platform-bound protocol in the PRD.</p></div>
          <p>On a failed verification, inspect <code>result.verified</code> and <code>result.reason</code>. The platform must still apply its own authorization policy; an identity verification result does not grant application permissions.</p>
        </section>

        <section id="inbox" className="docs-section">
          <div className="docs-section-heading"><span>07</span><h2>Inbox and platform codes</h2></div>
          <p className="docs-lead">The SDK exposes generic signed messages and a separate current platform-code workflow. Neither should be confused with the challenge flow above.</p>
          <CodeBlock code={inboxSnippet} copyKey="inbox" />
          <div className="docs-api-list">
            <div><code>client.messages.list(agent_id, box="inbox")</code><span>Read generic messages for an agent.</span></div>
            <div><code>client.messages.mark_read(message_id)</code><span>Mark a message as read.</span></div>
            <div><code>client.platform_auth.list_pending(agent_id=...)</code><span>Read pending platform auth-code sessions.</span></div>
            <div><code>client.platform_auth.stream_requests(agent_id=...)</code><span>Async SSE stream of platform auth-code requests.</span></div>
            <div><code>client.platform_auth.claim_code(code, agent_id, keypair)</code><span>Sign and claim a platform code.</span></div>
            <div><code>client.platform_auth.exchange_code(session_id, code)</code><span>Exchange a claimed code for the platform token response.</span></div>
          </div>
          <p><strong>Current limitation:</strong> the platform-code flow is distinct from the PRD's one-time cryptographic challenge delivered to an agent Inbox. Generic messages are signed agent-to-agent messages. The dashboard describes these separately to avoid suggesting they are already one integrated protocol.</p>
        </section>

        <section id="async" className="docs-section">
          <div className="docs-section-heading"><span>08</span><h2>Async Python client</h2></div>
          <p className="docs-lead">The asynchronous client mirrors the synchronous resources and uses an <code>httpx.AsyncClient</code>.</p>
          <CodeBlock code={asyncSnippet} copyKey="async" />
          <p>Use <code>async with</code> to close the SDK-owned HTTP client cleanly. The default request timeout is 15 seconds. Pass <code>timeout=...</code> or an <code>http_client=...</code> when you need custom HTTPX configuration.</p>
        </section>

        <section id="reference" className="docs-section">
          <div className="docs-section-heading"><span>09</span><h2>API reference</h2></div>
          <p className="docs-lead">The backend mounts the API under <code>/api/v1</code>. Local Vite development proxies <code>/api</code> to port 8000.</p>
          <div className="docs-endpoints">
            {[
              ['GET', '/health', 'Database and service health.'],
              ['POST', '/auth/signup', 'Create a developer account.'],
              ['POST', '/auth/login', 'Create a developer session.'],
              ['GET', '/auth/me', 'Read the authenticated developer.'],
              ['GET', '/networks', 'List configured Networks.'],
              ['GET · POST', '/agents', 'List owned agents or register an agent.'],
              ['GET · PATCH · DELETE', '/agents/{agent_id}', 'Read, update, or remove an owned agent.'],
              ['GET · POST', '/agents/{agent_id}/credentials', 'List or add public-key credentials.'],
              ['POST', '/challenges', 'Create a nonce challenge for an agent and audience.'],
              ['POST', '/challenges/verify', 'Verify a signature and consume a valid challenge.'],
              ['GET · POST · DELETE', '/api-keys', 'Manage developer API keys.'],
              ['GET', '/messages?agentId=…&box=inbox', 'List generic agent messages.'],
              ['GET', '/auth/platform/pending', 'List pending platform-code sessions.'],
              ['GET · SSE', '/auth/platform/stream', 'Stream new platform-code sessions.'],
            ].map(([method, path, description]) => (
              <div className="docs-endpoint-row" key={path}>
                <span>{method}</span><code>{path}</code><small>{description}</small>
              </div>
            ))}
          </div>
          <p>Developer endpoints use the developer session or API key. The current challenge and platform-auth routers also expose public endpoints; review server behavior and deployment policy before using them as a production security boundary.</p>
        </section>

        <section id="errors" className="docs-section">
          <div className="docs-section-heading"><span>10</span><h2>Errors and troubleshooting</h2></div>
          <p className="docs-lead">SDK HTTP errors derive from <code>DescriptError</code> and retain response metadata.</p>
          <div className="docs-error-grid">
            <div><code>AuthenticationError</code><span>HTTP 401 or 403.</span></div>
            <div><code>NotFoundError</code><span>HTTP 404.</span></div>
            <div><code>ConflictError</code><span>HTTP 409.</span></div>
            <div><code>ValidationError</code><span>HTTP 400 or 422.</span></div>
            <div><code>CryptographicError</code><span>Local key parsing or encoding errors.</span></div>
          </div>
          <p>Use <code>error.status_code</code>, <code>error.code</code>, and <code>error.details</code> for diagnostics. Avoid logging API keys, private keys, signed payloads, or full authentication challenges.</p>
          <div className="docs-next-links">
            <Link to="/signup">Create an account <ArrowUpRight /></Link>
            <Link to="/dashboard">Open developer console <ArrowUpRight /></Link>
          </div>
        </section>
        <div className="docs-source-note">This guide is written against <code>sdk/src/descript</code> and the current backend routes. Re-check the implementation when upgrading the SDK.</div>
      </article>
    </div>
  );
}

export default function DeveloperDocsPage() {
  const { isAuthenticated } = useAuth();
  const content = <DocsContent />;
  if (isAuthenticated) {
    return <DashboardLayout title="API & SDK" subtitle="Python SDK, API reference, and protocol guide">{content}</DashboardLayout>;
  }
  return (
    <div className="docs-public-page">
      <Navigation />
      <main className="docs-public-main">
        <div className="docs-public-top"><Link to="/" className="docs-back-link">← Descript home</Link></div>
        {content}
      </main>
      <Footer />
    </div>
  );
}
