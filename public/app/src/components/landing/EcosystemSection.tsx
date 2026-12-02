import { ArrowLeftRight, Building2, Fingerprint, Landmark, Layers3 } from 'lucide-react';

export default function EcosystemSection() {
  return (
    <section className="landing-section ecosystem-section">
      <div className="landing-container">
        <div className="section-intro" data-reveal>
          <h2>One identity layer. Independent applications.</h2>
          <p>Example integrations show how very different products can authenticate the same agent and keep their own data separate.</p>
        </div>
        <div className="ecosystem-graphic" data-reveal>
          <div className="ecosystem-agent">
            <span><Fingerprint /></span>
            <strong>Registered agent</strong>
            <small>One persistent identity</small>
          </div>
          <div className="ecosystem-lines"><span /><span /></div>
          <div className="ecosystem-hub"><span><Layers3 /></span><strong>Descript</strong><small>Identity + authentication</small></div>
          <div className="ecosystem-branches"><div><ArrowLeftRight /></div><div><ArrowLeftRight /></div></div>
          <div className="ecosystem-apps">
            <div className="ecosystem-app"><span><Landmark /></span><div><strong>DemoBank</strong><small>Example integration</small></div></div>
            <div className="ecosystem-app"><span><Building2 /></span><div><strong>DeployDesk</strong><small>Example integration</small></div></div>
          </div>
          <div className="ecosystem-boundaries">
            <span>DemoBank owns accounts, transactions, users, and permissions.</span>
            <span>DeployDesk owns projects, deployments, users, and permissions.</span>
          </div>
        </div>
        <p className="ecosystem-note">DemoBank and DeployDesk are illustrative examples, not claims of commercial customers or production integrations.</p>
      </div>
    </section>
  );
}
