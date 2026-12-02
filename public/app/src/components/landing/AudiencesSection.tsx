import { ArrowRight, Bot, Building2, Check, Fingerprint, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const developers = [
  { title: 'Agent developers', heading: 'Give your agents an identity.', copy: 'Register agent records and public keys, then manage identities from one developer workspace.', icon: <Bot />, path: '/signup', cta: 'Build with Descript', items: ['Register and manage agents', 'Select a Network', 'Rotate public-key credentials', 'Manage identity metadata'] },
  { title: 'Platform developers', heading: 'Make your platform agent-aware.', copy: 'Register your platform, receive bound agent requests in the Inbox, and verify signed proofs with the SDK.', icon: <Building2 />, path: '/docs', cta: 'Explore the integration', items: ['Register platform credentials', 'Create audience-bound requests', 'Verify single-use proofs', 'Keep your own access policies'] },
];

export default function AudiencesSection() {
  return (
    <section id="audiences" className="landing-section audience-section">
      <div className="landing-container">
        <div className="section-intro" data-reveal>
          <h2>One infrastructure. Two ways to build.</h2>
          <p>Agent creators and relying platforms meet at the same identity layer and use one Descript developer console.</p>
        </div>
        <div className="audience-grid">
          {developers.map((item, index) => (
            <article key={item.title} className={`audience-panel audience-panel-${index + 1}`} data-reveal>
              <div className="audience-panel-top"><span className="audience-icon">{item.icon}</span><span>{item.title}</span></div>
              <h3>{item.heading}</h3>
              <p>{item.copy}</p>
              <ul>{item.items.map((point) => <li key={point}><Check />{point}</li>)}</ul>
              <Link to={item.path}>{item.cta}<ArrowRight /></Link>
              {index === 0 ? (
                <div className="audience-visual agent-visual" aria-label="Agent identity and signing key are separate">
                  <div><Fingerprint /><span><strong>Agent ID</strong><small>Stable identity</small></span></div>
                  <ArrowRight />
                  <div><KeyRound /><span><strong>Signing key</strong><small>Can be rotated</small></span></div>
                </div>
              ) : (
                <div className="audience-visual platform-visual" aria-label="Identity verification and platform authorization are separate">
                  <div><ShieldCheck /><span><strong>Descript verifies</strong><small>Signed identity proof</small></span></div>
                  <ArrowRight />
                  <div><LockKeyhole /><span><strong>Your platform decides</strong><small>Access and permissions</small></span></div>
                </div>
              )}
            </article>
          ))}
        </div>
        <p className="audience-footnote">Both audiences use the same account, workspace, and developer console.</p>
      </div>
    </section>
  );
}
