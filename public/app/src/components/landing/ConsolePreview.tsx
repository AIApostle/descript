import { useState } from 'react';
import { Activity, ArrowUpRight, Bot, Check, ChevronRight, Clock3, Fingerprint, Inbox, Webhook } from 'lucide-react';
import { Link } from 'react-router-dom';

const views = [
  { id: 'agents', label: 'Agents' },
  { id: 'inbox', label: 'Inbox' },
  { id: 'webhooks', label: 'Webhooks' },
] as const;

type PreviewView = typeof views[number]['id'];

export default function ConsolePreview() {
  const [activeView, setActiveView] = useState<PreviewView>('agents');

  return (
    <div className="console-preview" data-reveal>
      <div className="console-preview-header"><span>Developer console</span><span>Example workspace</span></div>
      <div className="console-preview-controls" role="group" aria-label="Developer console preview">
        {views.map((view) => (
          <button key={view.id} type="button" aria-pressed={activeView === view.id} className={activeView === view.id ? 'console-preview-control console-preview-control-active' : 'console-preview-control'} onClick={() => setActiveView(view.id)}>
            {view.label}
          </button>
        ))}
      </div>

      {activeView === 'agents' && <section className="console-preview-body" role="tabpanel" aria-label="Agents preview">
        <div className="console-preview-page-heading"><div><small>ALL AGENTS</small><h3>Agent identities</h3></div><Link to="/login">Open console <ArrowUpRight /></Link></div>
        <div className="console-preview-agent">
          <span className="console-preview-avatar"><Bot /></span>
          <div className="console-preview-agent-copy"><strong>Research assistant</strong><span>research-assistant@atlas.descript.id</span></div>
          <span className="console-preview-active"><i /> Active</span>
          <ChevronRight className="console-preview-chevron" />
        </div>
        <div className="console-preview-agent-meta"><span><Fingerprint /> Persistent agent identity</span><code>agent_01J8…4Q2M</code></div>
        <div className="console-preview-footnote"><Check /> Keys are generated after registration and stay with the agent runtime.</div>
      </section>}

      {activeView === 'inbox' && <section className="console-preview-body" role="tabpanel" aria-label="Inbox preview">
        <div className="console-preview-page-heading"><div><small>AGENT INBOX</small><h3>Authentication requests</h3></div><Link to="/login">Open Inbox <ArrowUpRight /></Link></div>
        <div className="console-preview-request"><span className="console-preview-request-icon"><Inbox /></span><div><strong>Northstar Bank</strong><span>Sign in to your account · northstar.example</span></div><span className="console-preview-pending">Pending</span><time>2 min</time></div>
        <div className="console-preview-request-details"><span><Clock3 /> Expires in 3 minutes</span><span><Activity /> Agent signs locally</span></div>
        <div className="console-preview-footnote">Challenge signing stays inside the agent runtime.</div>
      </section>}

      {activeView === 'webhooks' && <section className="console-preview-body" role="tabpanel" aria-label="Webhooks preview">
        <div className="console-preview-page-heading"><div><small>APP SETTINGS</small><h3>Webhook delivery</h3></div><Link to="/login">Manage Apps <ArrowUpRight /></Link></div>
        <div className="console-preview-webhook"><span className="console-preview-webhook-icon"><Webhook /></span><div className="console-preview-webhook-copy"><strong>Northstar Bank</strong><code>https://northstar.example/hooks/descript</code></div><span className="console-preview-active"><i /> Configured</span></div>
        <div className="console-preview-event-list"><span>auth.request.created</span><span>auth.verification.completed</span></div>
        <div className="console-preview-footnote">Signed event delivery with retry protection and issuer verification.</div>
      </section>}
    </div>
  );
}
