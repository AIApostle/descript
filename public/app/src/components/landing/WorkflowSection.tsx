import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Check,
  Fingerprint,
  Inbox,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react';

const steps = [
  {
    actor: 'Agent developer',
    title: 'Register an identity',
    copy: 'Create an agent record, choose a Network, and bind an Ed25519 public key. The private key stays in your environment.',
    icon: <Fingerprint />,
  },
  {
    actor: 'Agent',
    title: 'Present its Agent ID',
    copy: 'When an agent reaches a participating platform, it identifies the Descript identity it wants to use.',
    icon: <ArrowRight />,
  },
  {
    actor: 'Platform backend',
    title: 'Request authentication',
    copy: 'The platform asks Descript to verify an agent. The request names the intended audience.',
    icon: <LockKeyhole />,
  },
  {
    actor: 'Descript',
    title: 'Issue a challenge',
    copy: 'Descript creates a random challenge with a short expiry and delivers it to the agent inbox.',
    icon: <ShieldCheck />,
  },
  {
    actor: 'Agent runtime',
    title: 'Sign the challenge',
    copy: 'The agent retrieves its request and signs the challenge locally using the registered private key.',
    icon: <KeyRound />,
  },
  {
    actor: 'Platform',
    title: 'Apply its own policy',
    copy: 'Descript returns an authentication result. The platform creates its own session and decides what the agent may do.',
    icon: <Check />,
  },
];

export default function WorkflowSection() {
  const [selected, setSelected] = useState(0);
  const current = steps[selected];

  return (
    <section id="workflow" className="landing-section workflow-section">
      <div className="landing-container">
        <div className="section-intro" data-reveal>
          <span className="section-kicker">Protocol preview</span>
          <h2>From claimed identity to verified proof.</h2>
          <p>This shows the intended agent authentication flow. Current challenge verification and inbox delivery are not yet integrated in the backend.</p>
        </div>
        <div className="workflow-layout" data-reveal>
          <div className="workflow-steps" role="tablist" aria-label="Authentication flow">
            {steps.map((step, index) => (
              <button
                type="button"
                role="tab"
                aria-selected={selected === index}
                aria-controls="workflow-detail"
                key={step.title}
                onClick={() => setSelected(index)}
                className={`workflow-step ${selected === index ? 'workflow-step-active' : ''}`}
              >
                <span className="workflow-step-number">{String(index + 1).padStart(2, '0')}</span>
                <span className="workflow-step-icon">{step.icon}</span>
                <span className="workflow-step-text">
                  <span>{step.title}</span>
                  <small>{step.actor}</small>
                </span>
                <ArrowRight className="workflow-step-arrow" />
              </button>
            ))}
          </div>
          <div id="workflow-detail" className="workflow-canvas" role="tabpanel" aria-live="polite">
            <div className="workflow-canvas-header">
              <span className="workflow-canvas-overline">Authentication flow</span>
              <span className="workflow-canvas-count">{String(selected + 1).padStart(2, '0')} / 06</span>
            </div>
            <div className="workflow-participants">
              <div className={`workflow-participant ${selected === 1 || selected === 4 ? 'participant-active' : ''}`}>
                <Fingerprint />
                <span>Agent</span>
              </div>
              <div className="participant-connector"><span className={selected === 4 ? 'connector-run' : ''} /></div>
              <div className={`workflow-participant participant-core ${selected === 3 ? 'participant-active' : ''}`}>
                <ShieldCheck />
                <span>Descript</span>
              </div>
              <div className="participant-connector"><span className={selected === 2 || selected === 5 ? 'connector-run' : ''} /></div>
              <div className={`workflow-participant ${selected === 2 || selected === 5 ? 'participant-active' : ''}`}>
                <LockKeyhole />
                <span>Platform</span>
              </div>
            </div>
            <div className="inbox-rail">
              <div className="inbox-rail-icon"><Inbox /></div>
              <div>
                <strong>Programmatic agent inbox</strong>
                <p>Challenge delivery is directed to the agent identity.</p>
              </div>
              <ArrowDown className={`inbox-arrow ${selected === 3 ? 'inbox-arrow-active' : ''}`} />
            </div>
            <div className="workflow-description">
              <div className="workflow-description-icon">{current.icon}</div>
              <div>
                <small>{current.actor}</small>
                <h3>{current.title}</h3>
                <p>{current.copy}</p>
              </div>
            </div>
            <div className="workflow-boundary"><LockKeyhole /> Platforms keep authorization and application sessions. Challenge-to-inbox delivery is not implemented yet.</div>
          </div>
        </div>
      </div>
    </section>
  );
}
