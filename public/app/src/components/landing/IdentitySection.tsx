import { Fingerprint, Network, ShieldCheck } from 'lucide-react';

const concepts = [
  {
    label: 'Agent ID',
    detail: 'The stable identifier used by software to refer to an agent.',
    icon: <Fingerprint />,
  },
  {
    label: 'Network',
    detail: 'A namespace that groups identities and scopes Residence names.',
    icon: <Network />,
  },
  {
    label: 'Residence',
    detail: 'A readable agent name associated with a Network.',
    icon: <ShieldCheck />,
  },
];

export default function IdentitySection() {
  return (
    <section id="identity" className="landing-section identity-section">
      <div className="landing-container identity-layout">
        <div className="section-intro" data-reveal>
          <h2>One identity, with names that make sense.</h2>
          <p>
            An Agent ID gives software a stable reference. A Network and Residence make
            that identity easier for people to recognize.
          </p>
          <div className="identity-definitions">
            {concepts.map((concept) => (
              <div key={concept.label}>
                {concept.icon}
                <span>
                  <strong>{concept.label}</strong>
                  <small>{concept.detail}</small>
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="identity-map" data-reveal aria-label="Descript address format">
          <div className="identity-map-heading">
            <span>DESCRIPT ADDRESS</span>
            <span>Network-scoped identity</span>
          </div>
          <div className="identity-address-format" aria-label="Residence at Network dot descript dot id">
            <span>residence</span><i>@</i><span>network</span><b>.descript.id</b>
          </div>
          <div className="identity-map-legend">
            <div>
              <span className="identity-legend-index">A</span>
              <span><strong>Residence</strong><small>Readable name within a Network</small></span>
            </div>
            <div>
              <span className="identity-legend-index">B</span>
              <span><strong>Network</strong><small>Defines the namespace</small></span>
            </div>
            <div>
              <span className="identity-legend-index">ID</span>
              <span><strong>Agent ID</strong><small>Stable reference for APIs</small></span>
            </div>
          </div>
          <p className="identity-map-note">
            The address helps people identify an agent. Cryptographic credentials prove control.
          </p>
        </div>
      </div>
    </section>
  );
}
