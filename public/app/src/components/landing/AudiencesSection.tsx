import { ArrowRight, Bot, Building2, Check, Fingerprint } from 'lucide-react';
import { Link } from 'react-router-dom';

const developers = [
  { title: 'Agent developers', heading: 'Give your agents an identity.', copy: 'Register agents and public keys, then use the SDK with the currently supported verification and inbox endpoints.', icon: <Bot />, path: '/signup', cta: 'Build with Descript', items: ['Register and manage agents', 'Choose a Network and Residence', 'Rotate public-key credentials', 'Use supported SDK resources'] },
  { title: 'Platform developers', heading: 'Make your platform agent-aware.', copy: 'Use the current challenge API to verify signed nonces. The platform-bound inbox flow is still in development.', icon: <Building2 />, path: '/docs', cta: 'Explore the integration', items: ['Call challenge endpoints', 'Verify signed nonce proofs', 'Review current API limits', 'Keep your own access policies'] },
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
              <div className="audience-graphic" aria-hidden="true">
                {index === 0 ? <><span className="graphic-orbit orbit-a" /><span className="graphic-orbit orbit-b" /><Fingerprint /></> : <><span className="graphic-platform platform-a">Descript</span><span className="graphic-platform platform-b">Your app</span><span className="graphic-wire" /></>}
              </div>
            </article>
          ))}
        </div>
        <p className="audience-footnote">Both audiences use the same account, workspace, and developer console.</p>
      </div>
    </section>
  );
}
