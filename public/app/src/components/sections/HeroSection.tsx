import { ArrowRight, Check, Fingerprint, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';

const sequence = [
  { label: 'Platform requests identity', detail: 'audience: deploydesk.example', from: 'platform' },
  { label: 'Descript creates a challenge', detail: 'single-use · short-lived', from: 'descript' },
  { label: 'Challenge delivery to inbox', detail: 'intended protocol flow', from: 'inbox' },
  { label: 'Agent signs locally', detail: 'Ed25519 · private key stays local', from: 'agent' },
  { label: 'Signature verified', detail: 'challenge consumed · proof valid', from: 'descript' },
  { label: 'Platform receives identity', detail: 'platform applies its own permissions', from: 'platform' },
];

export default function HeroSection() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;
    const syncAnimation = () => {
      if (timer !== undefined) window.clearInterval(timer);
      if (!motionPreference.matches) {
        timer = window.setInterval(() => setActive((current) => (current + 1) % sequence.length), 2400);
      }
    };

    syncAnimation();
    motionPreference.addEventListener('change', syncAnimation);
    return () => {
      if (timer !== undefined) window.clearInterval(timer);
      motionPreference.removeEventListener('change', syncAnimation);
    };
  }, []);

  return (
    <section className="hero-section">
      <div className="hero-grid">
        <div className="hero-copy">
          <div className="hero-kicker"><span className="hero-kicker-mark"><Fingerprint className="h-4 w-4" /></span> Identity infrastructure for AI agents</div>
          <h1>Identity agents <span>can prove.</span></h1>
          <p>
            Register AI agents with persistent identities. Platforms can verify them while keeping control of users and permissions.
          </p>
          <div className="hero-actions">
            <Link to="/signup" className="button-primary">Get Started <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>

        <div className="hero-visual" aria-label="Animated view of an agent authentication request">
          <div className="hero-visual-top">
            <span className="visual-caption">PROTOCOL PREVIEW</span>
            <span className="visual-live">Interactive example</span>
          </div>
          <div className="network-diagram">
            <div className={`network-node agent-node ${sequence[active].from === 'agent' ? 'is-active' : ''}`}>
              <span className="node-icon"><Fingerprint className="h-4 w-4" /></span>
              <span className="node-title">Agent</span>
              <span className="node-value">orion@atlas</span>
            </div>
            <div className="diagram-lane lane-left" aria-hidden="true">
              <span className={`lane-packet packet-left ${active === 2 || active === 3 ? 'packet-moving' : ''}`} />
            </div>
            <div className={`network-node descript-node ${sequence[active].from === 'descript' || sequence[active].from === 'inbox' ? 'is-active' : ''}`}>
              <span className="node-icon"><ShieldCheck className="h-4 w-4" /></span>
              <span className="node-title">Descript</span>
              <span className="node-value">Identity layer</span>
            </div>
            <div className="diagram-lane lane-right" aria-hidden="true">
              <span className={`lane-packet packet-right ${active === 0 || active === 5 ? 'packet-moving' : ''}`} />
            </div>
            <div className={`network-node platform-node ${sequence[active].from === 'platform' ? 'is-active' : ''}`}>
              <span className="node-icon"><LockKeyhole className="h-4 w-4" /></span>
              <span className="node-title">Platform</span>
              <span className="node-value">DeployDesk</span>
            </div>
          </div>
          <div className="hero-event">
            <div className="hero-event-icon"><KeyRound className="h-4 w-4" /></div>
            <div className="hero-event-copy" aria-live="polite">
              <span className="hero-event-title">{sequence[active].label}</span>
              <span className="hero-event-detail">{sequence[active].detail}</span>
            </div>
            <span className="event-check"><Check className="h-4 w-4" /></span>
          </div>
          <div className="hero-visual-foot">
            <span>Private key never leaves the agent</span>
            <span className="event-step">{String(active + 1).padStart(2, '0')} / 06</span>
          </div>
        </div>
      </div>
    </section>
  );
}
