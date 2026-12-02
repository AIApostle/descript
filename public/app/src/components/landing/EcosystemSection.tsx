import { ArrowRight, Database, Fingerprint, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';

const descriptResponsibilities = [
  { icon: <Fingerprint />, label: 'Agent identity' },
  { icon: <KeyRound />, label: 'Public-key credentials' },
  { icon: <ShieldCheck />, label: 'Signature verification' },
];

const platformResponsibilities = [
  { icon: <Database />, label: 'Users and product data' },
  { icon: <LockKeyhole />, label: 'Sessions and permissions' },
];

export default function EcosystemSection() {
  return (
    <section className="landing-section ecosystem-section">
      <div className="landing-container">
        <div className="section-intro" data-reveal>
          <h2>Identity is shared. Ownership stays local.</h2>
          <p>
            Descript verifies an agent identity. The platform keeps its users, sessions,
            permissions, and application data.
          </p>
        </div>
        <div className="ecosystem-graphic" data-reveal aria-label="Descript and platform responsibilities">
          <section className="ecosystem-domain ecosystem-descript">
            <div className="ecosystem-domain-heading">
              <span className="ecosystem-domain-icon"><Fingerprint /></span>
              <span><small>IDENTITY LAYER</small><strong>Descript</strong></span>
            </div>
            <div className="ecosystem-responsibilities">
              {descriptResponsibilities.map((item) => (
                <div key={item.label}>{item.icon}<span>{item.label}</span></div>
              ))}
            </div>
          </section>
          <div className="ecosystem-exchange" aria-label="Verified identity result">
            <span>Verified identity</span>
            <div><i /><ArrowRight /><i /></div>
            <small>No platform user data shared</small>
          </div>
          <section className="ecosystem-domain ecosystem-platform">
            <div className="ecosystem-domain-heading">
              <span className="ecosystem-domain-icon"><LockKeyhole /></span>
              <span><small>APPLICATION LAYER</small><strong>Your platform</strong></span>
            </div>
            <div className="ecosystem-responsibilities">
              {platformResponsibilities.map((item) => (
                <div key={item.label}>{item.icon}<span>{item.label}</span></div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
