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
  { id: 'platforms', label: 'App registration', icon: <LockKeyhole /> },
  { id: 'verification', label: 'Challenge verification', icon: <LockKeyhole /> },
  { id: 'inbox', label: 'Agent Inbox', icon: <Braces /> },
  { id: 'async', label: 'Async Python client', icon: <Code2 /> },
  { id: 'reference', label: 'API reference', icon: <BookOpen /> },
  { id: 'errors', label: 'Errors and troubleshooting', icon: <CircleHelp /> },
];

const localInstall = 'pip install -e ./sdk';
const registerSnippet = `import os
from descript import Descript, KeyPair

keypair = KeyPair.generate()

with Descript(
    base_url="https://descript-ffch.onrender.com",
    api_key=os.environ["DESCRIPT_API_KEY"],
) as client:
    agent = client.agents.create(
        name="Invoice Assistant",
        byte_network="atlas",
        residence="invoice-assistant",
        public_key=keypair.public_key,
        description="Matches invoices with purchase orders",
    )

print(agent.id)
print(agent.residence)
# The API key needs agents:write to register agents.
# Store keypair.private_key_pem securely.
# Never send it to Descript.`;
const syncSnippet = `from descript import AuthenticationProof, Descript

with Descript(
    base_url="https://descript-ffch.onrender.com",
    platform_id="plt_...",
    platform_client_id="dsc_plt_...",
    platform_client_secret="dsc_sec_...",
) as client:
    # Deserialize the proof returned by your agent's authenticated callback.
    proof = AuthenticationProof.model_validate(serialized_agent_proof)
    result = client.authentication.verify(
        proof=proof,
        expected_agent_id="agent_...",
        expected_audience="deploydesk.example",
    )

if not result.verified:
    raise PermissionError(result.reason)`;
const asyncSnippet = `from descript import AsyncDescript

async with AsyncDescript(
    base_url="https://descript-ffch.onrender.com",
    platform_id="plt_...",
    platform_client_id="dsc_plt_...",
    platform_client_secret="dsc_sec_...",
) as client:
    request = await client.authentication.create_request(
        agent_address="invoice-assistant@atlas.descript.id",
        audience="deploydesk.example",
        purpose="account_access",
    )`;
const platformSnippet = `import os
from descript import Descript

with Descript(
    base_url="https://descript-ffch.onrender.com",
    token=os.environ["DESCRIPT_DEVELOPER_SESSION_TOKEN"],
) as client:
    platform, credential = client.platforms.create(
        name="DeployDesk",
        slug="deploydesk",
        domain="deploydesk.example",
        callback_url="https://deploydesk.example/descript/events",
        allowed_audiences=["deploydesk.example"],
    )

    print(platform.id, credential.clientId)
    print(credential.clientSecret)  # Store once in a server-side secret manager`;
const inboxSnippet = `from descript import AsyncDescript, KeyPair

keypair = KeyPair.from_env("DESCRIPT_AGENT_PRIVATE_KEY")
agent_id = "agent_..."

async with AsyncDescript(base_url="https://descript-ffch.onrender.com") as client:
    items = await client.inbox.list(agent_id, keypair)
    for item in items:
        challenge = item.to_challenge()
        proof = client.authentication.sign_challenge(
            challenge,
            keypair,
            agent_id=agent_id,
            expected_audience=item.audience,
            require_audience=True,
        )
        print(item.platformId, item.platformName, item.audience, proof.signature)`;

const snippetText: Record<string, string> = {
  install: localInstall,
  register: registerSnippet,
  sync: syncSnippet,
  async: asyncSnippet,
  platforms: platformSnippet,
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
    <div className="docs-shell">
      <aside className="docs-sidebar">
        <div className="docs-sidebar-heading">
          <div className="docs-sidebar-title">GUIDES</div>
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
        <div className="docs-sidebar-note">
          <span><Command /></span>
          <strong>SDK is in this repo</strong>
          <p>Python package source: <code>sdk/src/descript</code></p>
        </div>
      </aside>

      <article className="docs-article">
        <div className="docs-breadcrumb"><span>Developers</span><ChevronRight /><span>Python SDK</span></div>
        <header className="docs-page-heading">
          <div className="docs-title-icon"><BookOpen /></div>
          <span className="section-kicker">Integration guide</span>
          <h1>Build with Descript.</h1>
          <p>Register agent identities, identify your platform, and verify agent requests with the Descript API and Python SDK.</p>
          <div className="docs-meta"><span>Python 3.11+</span><span>Sync and async clients</span><span>Ed25519</span></div>
        </header>
        <section id="quickstart" className="docs-section">
          <div className="docs-section-heading"><span>01</span><h2>Quickstart</h2></div>
          <p className="docs-lead">Install the SDK from this repository, generate a key locally, then register the public key with Descript.</p>
          <div className="docs-callout docs-callout-info"><Network /><p><strong>Repository install.</strong> The package declares version 0.1.0, but this guide does not assume it has been published to PyPI. Use the local source until a release is available.</p></div>
          <h3>Install from the repository</h3>
          <CodeBlock code={localInstall} copyKey="install" language="shell" />
          <p>From another Python project in this checkout, use <code>uv add --editable ../sdk</code>. To build a distributable package, run <code>uv build</code> from the <code>sdk/</code> directory.</p>
          <h3>Create an identity</h3>
          <CodeBlock code={registerSnippet} copyKey="register" />
          <p>Set <code>base_url</code> to the backend origin without <code>/api/v1</code> (defaults to <code>https://descript-ffch.onrender.com</code> in production; pass <code>environment="development"</code> for <code>http://localhost:8000</code>). Do not put developer API keys or platform secrets in browser code.</p>
          <p>Choose the agent's permanent Residence during registration. See <button type="button" className="docs-inline-link" onClick={() => navigateDoc('concepts')}>Identity concepts</button> for how Agent ID, Network, Residence, and platform credentials fit together.</p>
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
              <p>A permanent, Network-scoped name chosen during registration. Availability checks are advisory; agent creation reserves the name atomically, and it cannot later be renamed or reused.</p>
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
              <p>An integrating application registered by a developer. Its immutable Platform ID and server-side client credentials identify the caller to Descript. The secret is shown only once.</p>
            </article>
            <article>
              <ShieldCheck />
              <h3>Audience and challenge</h3>
              <p>An audience identifies the service a challenge is intended for. Challenges bind the registered Platform ID, audience, agent, request, and purpose, then arrive in that agent's programmatic Inbox.</p>
            </article>
          </div>
          <div className="docs-callout docs-callout-info"><CircleHelp /><p><strong>Identity is not authorization.</strong> Descript verifies which agent controls an identity. The relying platform still decides what that agent may access or do.</p></div>
        </section>

        <section id="authentication" className="docs-section">
          <div className="docs-section-heading"><span>03</span><h2>Authentication model</h2></div>
          <p className="docs-lead">Descript uses separate credentials for developer API access and agent signing.</p>
          <div className="docs-credential-table">
            <div className="docs-table-head"><span>Credential</span><span>Used by</span><span>Secret material</span></div>
            <div><strong>Developer session</strong><span>Developer dashboard / Python SDK</span><span>Platform and API-key administration</span></div>
            <div><strong>Developer API key</strong><span>Backend / Python SDK</span><span>Scoped agent access and verification; sent as <code>X-API-Key</code></span></div>
            <div><strong>Agent Ed25519 keypair</strong><span>Agent runtime</span><span>Private key remains with agent</span></div>
            <div><strong>Platform client ID and secret</strong><span>Platform backend</span><span>Challenge creation and verification only</span></div>
          </div>
          <p>A developer API key is for scripts that call Descript's agent API. It is not an App credential: Apps use their own client ID and secret to create challenges and submit verification. Developer API keys support scoped agent access and Bytecript verification; use a signed-in session to manage Apps or API keys. New developer keys default to read-only. Never put secrets in browser code.</p>
        </section>

        <section id="agents" className="docs-section">
          <div className="docs-section-heading"><span>04</span><h2>Agents and Networks</h2></div>
          <p className="docs-lead">Use <code>client.networks</code> to discover configured Networks and <code>client.agents</code> to manage identities owned by the developer account.</p>
          <div className="docs-api-list">
            <div><code>client.networks.list()</code><span>List configured Networks.</span></div>
            <div><code>client.networks.get(slug)</code><span>Fetch a Network by slug.</span></div>
            <div><code>client.agents.list(status=..., byte_network=..., search=...)</code><span>List and filter your agents.</span></div>
            <div><code>client.agents.get(agent_id)</code><span>Fetch an owned agent.</span></div>
            <div><code>client.agents.check_residence(network, residence)</code><span>Check current Network-scoped Residence availability.</span></div>
            <div><code>client.agents.create(name=..., residence=..., public_key=...)</code><span>Register an agent and atomically reserve its permanent Residence.</span></div>
            <div><code>client.agents.create_with_server_generated_key(...)</code><span>Create the identity first, then provision a key in one request; save the private key immediately.</span></div>
            <div><code>client.agents.update(agent_id, description=...)</code><span>Update mutable description and public metadata; identity fields stay fixed.</span></div>
            <div><code>client.agents.suspend / reactivate / revoke</code><span>Change an agent's lifecycle status.</span></div>
            <div><code>client.agents.get_audit(agent_id)</code><span>Read an agent's audit events.</span></div>
          </div>
          <p>The immutable internal Agent ID is the machine reference. The readable Agent ID is the address derived from the Agent Name and Network, such as <code>residence@network.descript.id</code>. Availability can change between checking and registration, so handle conflicts by choosing another Agent Name.</p>
        </section>

        <section id="credentials" className="docs-section">
          <div className="docs-section-heading"><span>05</span><h2>Credentials and keys</h2></div>
          <p className="docs-lead">The Python SDK generates keys locally by default. The dashboard can also provision a key after identity creation and return the private key once.</p>
          <div className="docs-key-row"><KeyRound /><div><strong>Generate</strong><code>KeyPair.generate()</code><small>Create a local Ed25519 keypair.</small></div></div>
          <div className="docs-key-row"><Fingerprint /><div><strong>Import</strong><code>KeyPair.from_pem(data)</code><small>Load PEM, Base64, or a key file with <code>KeyPair.from_file(path)</code>.</small></div></div>
          <div className="docs-key-row"><ShieldCheck /><div><strong>Inspect public data</strong><code>public_key_b64 · public_key_pem · fingerprint</code><small>These properties expose public-key encodings and the SHA-256 fingerprint.</small></div></div>
          <div className="docs-callout docs-callout-warning"><LockKeyhole /><p><strong>Protect private material.</strong> <code>private_key_pem</code> returns unencrypted PKCS#8 PEM. <code>save_pem(path)</code> attempts to set file mode 0600. Store the key in an appropriate secret manager or protected runtime filesystem. Never print it or commit it. Server-provisioned keys are returned once and are not recoverable.</p></div>
          <h3>Key lifecycle methods</h3>
          <div className="docs-api-list">
            <div><code>client.credentials.list(agent_id)</code><span>List registered public-key credentials.</span></div>
            <div><code>client.credentials.add(agent_id, public_key=...)</code><span>Add another public key.</span></div>
            <div><code>client.credentials.rotate(agent_id, new_public_key=...)</code><span>Add a key with <code>deactivate_existing=True</code>.</span></div>
            <div><code>client.credentials.revoke(agent_id, credential_id)</code><span>Revoke a credential.</span></div>
          </div>
        </section>

        <section id="platforms" className="docs-section">
          <div className="docs-section-heading"><span>06</span><h2>App registration</h2></div>
          <p className="docs-lead">Register each integrating service once, then use its server-side credential to create and verify agent authentication requests.</p>
          <CodeBlock code={platformSnippet} copyKey="platforms" />
          <div className="docs-api-list">
            <div><code>client.platforms.create(...)</code><span>Register a platform with a signed-in developer session token.</span></div>
            <div><code>client.platforms.list() / get(platform_id)</code><span>List or retrieve Apps owned by the developer.</span></div>
            <div><code>client.platforms.rotate_secret(platform_id)</code><span>Rotate a platform secret. Store the returned secret immediately.</span></div>
            <div><code>client.platforms.revoke_credential(platform_id, credential_id)</code><span>Revoke one platform credential.</span></div>
            <div><code>client.platforms.revoke(platform_id)</code><span>Disable an App and its ability to authenticate requests.</span></div>
          </div>
          <div className="docs-callout docs-callout-info"><Braces /><p><strong>App callbacks.</strong> Configure an HTTPS callback URL to receive <code>auth.request.created</code> and <code>auth.verification.completed</code>. Descript signs <code>timestamp + "." + raw request body</code> with its Ed25519 issuer key. Verify the signature using <code>GET /issuer</code>, enforce timestamp freshness, and deduplicate <code>X-Descript-Webhook-Id</code>.</p></div>
          <div className="docs-api-list">
            <div><code>POST /platforms/{'{platform_id}'}/webhooks/test</code><span>Send a signed <code>webhook.test</code> event to the configured callback. The App owner can run this from App settings.</span></div>
          </div>
          <div className="docs-callout docs-callout-warning"><LockKeyhole /><p><strong>Keep App secrets server-side.</strong> Descript returns a client secret only when it is created or rotated. Store it in a secret manager, restrict its scopes and allowed audiences, and never expose it to browser clients.</p></div>
        </section>

        <section id="verification" className="docs-section">
          <div className="docs-section-heading"><span>07</span><h2>Challenge verification</h2></div>
          <p className="docs-lead">A registered platform requests a short-lived challenge. The agent retrieves it from its Inbox and signs the bound request context.</p>
          <CodeBlock code={syncSnippet} copyKey="sync" />
          <p>Use <code>client.authentication.create_request()</code> to create a platform-bound v2.1 request and <code>client.authentication.verify()</code> to verify the agent's proof. The SDK binds the platform ID, audience, purpose, context hash, timestamp, nonce, and expiry into the signed canonical payload. Challenge verification is single-use.</p>
          <p>On failure, inspect the SDK error and response details. A successful identity verification does not grant application permissions; apply your own authorization policy after verification.</p>
        </section>

        <section id="inbox" className="docs-section">
          <div className="docs-section-heading"><span>08</span><h2>Agent Inbox</h2></div>
          <p className="docs-lead">Agent runtimes retrieve only their own pending authentication requests using the agent's signing key.</p>
          <CodeBlock code={inboxSnippet} copyKey="inbox" />
          <div className="docs-api-list">
            <div><code>client.inbox.list_auth_requests(agent_id, keypair)</code><span>Retrieve pending authentication challenges for this agent.</span></div>
            <div><code>client.inbox.list_auth_requests(agent_id, keypair, app_id=...)</code><span>Optionally filter this agent Inbox to requests from one App.</span></div>
            <div><code>item.to_challenge()</code><span>Convert a validated Inbox item into a challenge for proof signing.</span></div>
            <div><code>client.authentication.sign_challenge(...)</code><span>Check agent and audience context, then sign locally with Ed25519.</span></div>
          </div>
          <p>The Inbox response includes platform identity, audience, purpose, request context, and expiry so the agent can apply its own policy before signing. Keep the agent private key in the runtime and never send it to Descript.</p>
        </section>

        <section id="async" className="docs-section">
          <div className="docs-section-heading"><span>09</span><h2>Async Python client</h2></div>
          <p className="docs-lead">The asynchronous client mirrors the synchronous resources and uses an <code>httpx.AsyncClient</code>.</p>
          <CodeBlock code={asyncSnippet} copyKey="async" />
          <p>Use <code>async with</code> to close the SDK-owned HTTP client cleanly. The default request timeout is 15 seconds. Pass <code>timeout=...</code> or an <code>http_client=...</code> when you need custom HTTPX configuration.</p>
        </section>

        <section id="reference" className="docs-section">
          <div className="docs-section-heading"><span>10</span><h2>API reference</h2></div>
          <p className="docs-lead">Production API is hosted at <code>https://descript-ffch.onrender.com</code> with routes mounted under <code>/api/v1</code> (plus root health at <code>GET/HEAD /health</code>).</p>
          <div className="docs-endpoints">
            {[
              ['GET · HEAD', 'https://descript-ffch.onrender.com/health', 'Root service and Neon database health check.'],
              ['GET · HEAD', '/api/v1/health', 'Versioned service and database health check.'],
              ['POST', '/auth/signup', 'Create a developer account.'],
              ['POST', '/auth/login', 'Create a developer session.'],
              ['GET', '/auth/me', 'Read the authenticated developer.'],
              ['GET', '/networks', 'List configured Networks.'],
              ['GET', '/networks/{network_id}/residences/availability', 'Check Network-scoped Residence availability.'],
              ['GET · POST', '/agents', 'List owned agents or register an agent.'],
              ['POST', '/agents/register', 'Create an agent, then bind a server-generated key and return its private part once.'],
              ['GET · PATCH · DELETE', '/agents/{agent_id}', 'Read, update, or remove an owned agent.'],
              ['GET · POST', '/agents/{agent_id}/credentials', 'List or add public-key credentials.'],
              ['GET · POST', '/platforms', 'List or register developer-owned platforms.'],
              ['POST', '/platforms/{platform_id}/credentials/rotate', 'Rotate a platform credential.'],
              ['POST', '/authentication/requests', 'Create a platform-bound challenge and deliver it to the agent Inbox.'],
              ['GET', '/authentication/requests/{request_id}', 'Read a request owned by the authenticated platform.'],
              ['GET', '/agents/{agent_id}/inbox?status=pending&messageType=auth_challenge', 'Read pending requests using agent-bound authentication.'],
              ['GET', '/dashboard/inbox?agentId=...&appId=...', 'Read an owner-scoped aggregate Inbox; repeat filters to narrow by registered agents and Apps.'],
              ['POST', '/authentication/verify', 'Verify a proof and consume the challenge.'],
              ['GET · POST · DELETE', '/api-keys', 'Manage developer API keys.'],
            ].map(([method, path, description]) => (
              <div className="docs-endpoint-row" key={path}>
                <span>{method}</span><code>{path}</code><small>{description}</small>
              </div>
            ))}
          </div>
          <p>Developer management endpoints require developer authentication. Platform registration and verification require the registered platform credential. Inbox access is agent-authenticated and scoped to the agent. Review deployment policy and rate limits before production use.</p>
        </section>

        <section id="errors" className="docs-section">
          <div className="docs-section-heading"><span>11</span><h2>Errors and troubleshooting</h2></div>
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
