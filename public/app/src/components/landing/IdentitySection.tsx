import { Copy, Fingerprint, Network, ShieldCheck } from 'lucide-react';
import { useNotification } from '../../context/NotificationContext';

export default function IdentitySection() {
  const { showToast } = useNotification();
  const address = 'orion@atlas.descript.id';

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(address);
      showToast('Example address copied', 'success');
    } catch {
      showToast('Clipboard copy failed. Select and copy the address manually.', 'error');
    }
  };

  return (
    <section id="identity" className="landing-section identity-section">
      <div className="landing-container identity-layout">
        <div className="section-intro" data-reveal>
          <h2>An identity that stays with the agent.</h2>
          <p>Agent ID, Network, and Residence each have a different job. Together, they make an agent recognizable without tying identity to a mutable display name.</p>
          <div className="identity-definitions">
            <div><Fingerprint /><span><strong>Agent ID</strong><small>Immutable machine identifier.</small></span></div>
            <div><Network /><span><strong>Network</strong><small>Namespace for agent Residences.</small></span></div>
            <div><ShieldCheck /><span><strong>Residence</strong><small>Permanent name within its Network.</small></span></div>
          </div>
        </div>
        <div className="identity-demo" data-reveal>
          <div className="identity-demo-heading">
            <div><span className="identity-demo-mark"><Fingerprint /></span><span><strong>GetWell Assistant</strong><small>Example agent identity</small></span></div>
            <span className="identity-status"><i /> Active</span>
          </div>
          <div className="identity-address-label">DESCRIPT ADDRESS</div>
          <button type="button" className="identity-address" onClick={copyAddress} aria-label="Copy example Descript address">
            {address}<Copy />
          </button>
          <div className="identity-data">
            <div><span>Network</span><strong>atlas</strong></div>
            <div><span>Residence</span><strong>orion</strong></div>
            <div className="identity-data-wide"><span>Agent ID</span><strong>agent_82f91c…</strong></div>
            <div className="identity-data-wide"><span>Public key</span><strong>Ed25519 · SHA-256 fingerprint</strong></div>
          </div>
          <div className="identity-rule">
            <Network />
            <p><strong>Residence is permanent.</strong> “orion” may exist in a different Network, but only once in “atlas”. It cannot be renamed, transferred, or recycled.</p>
          </div>
          <p className="identity-note">Illustrative address format. Production domain and final address syntax depend on deployment configuration.</p>
        </div>
      </div>
    </section>
  );
}
