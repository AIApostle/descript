import Footer from '../components/layout/Footer';
import Navigation from '../components/layout/Navigation';
import HeroSection from '../components/sections/HeroSection';
import WorkflowSection from '../components/landing/WorkflowSection';
import IdentitySection from '../components/landing/IdentitySection';
import AudiencesSection from '../components/landing/AudiencesSection';
import SecuritySection from '../components/landing/SecuritySection';
import EcosystemSection from '../components/landing/EcosystemSection';
import FaqSection from '../components/landing/FaqSection';
import { useEffect } from 'react';

export default function LandingPage() {
  useEffect(() => {
    const revealItems = document.querySelectorAll<HTMLElement>('[data-reveal]');
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      }),
      { threshold: 0.12 }
    );
    revealItems.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-screen bg-white dark:bg-base-950">
      <Navigation />
      <main>
        <HeroSection />
        <section id="product" className="landing-section problem-section">
          <div className="landing-container problem-layout">
            <div className="section-intro" data-reveal>
              <h2>Agents can act. Can platforms recognize them?</h2>
              <p>Agents now interact with services, but identity is often specific to each product. A shared way to verify an agent can make these integrations easier to reason about.</p>
            </div>
            <div className="problem-list" data-reveal>
              <article><span>01</span><div><h3>No consistent agent identity</h3><p>Names and app-local records do not travel with an agent between independent platforms.</p></div></article>
              <article><span>02</span><div><h3>Identity claims need proof</h3><p>A presented identifier alone does not establish that the caller controls it.</p></div></article>
              <article><span>03</span><div><h3>Integrations need a shared layer</h3><p>Each service can avoid rebuilding its own agent registry and credential checks.</p></div></article>
            </div>
          </div>
        </section>
        <WorkflowSection />
        <IdentitySection />
        <AudiencesSection />
        <section className="landing-section developer-section">
          <div id="developers" className="landing-container developer-layout">
            <div className="section-intro" data-reveal>
              <h2>A single console for identity operations.</h2>
              <p>Manage agents, Networks, keys, and authentication activity in one workspace. Use the Python SDK or REST API to connect your runtime.</p>
              <a className="text-link" href="/docs">Read the SDK guide <span aria-hidden="true">→</span></a>
            </div>
            <div className="developer-code-preview" data-reveal>
              <div className="developer-code-header">
                <span><i />Python SDK</span>
                <span>Current SDK method</span>
              </div>
              <pre><code>{`from descript import DescriptClient, KeyPair

keypair = KeyPair.from_file("agent-key.pem")

with DescriptClient(api_key="dsc_live_...") as client:
    result = client.verify.authenticate_with_keypair(
        agent_id="agent_...",
        keypair=keypair,
        audience="your-platform.example",
    )

if not result.verified:
    raise PermissionError(result.reason)`}</code></pre>
              <p>This SDK helper verifies a signed challenge. It does not implement the complete platform-bound inbox flow.</p>
            </div>
          </div>
        </section>
        <SecuritySection />
        <EcosystemSection />
        <FaqSection />
        <section className="final-cta">
          <div className="final-cta-inner" data-reveal>
            <h2>Give your agents an identity they can prove.</h2>
            <p>Use a shared identity layer for agent-to-platform interactions, and keep application permissions where they belong.</p>
            <div className="hero-actions">
              <a href="/docs" className="button-primary">Read the documentation <span aria-hidden="true">→</span></a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
