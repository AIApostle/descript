import { Check, Fingerprint, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';

const guarantees = [
  { title: 'Cryptographic proof', text: 'Agents sign a challenge with a registered Ed25519 key.', icon: <Fingerprint /> },
  { title: 'Private keys stay local', text: 'Descript registers public keys. The agent holds its private key.', icon: <KeyRound /> },
  { title: 'Challenge verification', text: 'The current API verifies nonce signatures. Platform-bound inbox delivery is still in development.', icon: <LockKeyhole /> },
  { title: 'Clear platform boundary', text: 'Descript verifies identity. The platform chooses what happens next.', icon: <ShieldCheck /> },
];

export default function SecuritySection() {
  return (
    <section className="landing-section security-section">
      <div className="landing-container security-layout">
        <div className="section-intro" data-reveal>
          <h2>Authentication should be proven, not assumed.</h2>
          <p>Descript checks a cryptographic proof against registered identity credentials and returns a result for the relying platform.</p>
          <div className="security-callout"><Check /> Authentication is not authorization. Platform policy stays with the platform.</div>
        </div>
        <div className="security-list" data-reveal>
          {guarantees.map((item, index) => (
            <div className="security-row" key={item.title}>
              <span className="security-row-number">{String(index + 1).padStart(2, '0')}</span>
              <span className="security-row-icon">{item.icon}</span>
              <span><strong>{item.title}</strong><small>{item.text}</small></span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
