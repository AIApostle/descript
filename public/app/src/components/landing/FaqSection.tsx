import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

const faq = [
  ['What is Descript?', 'Descript provides persistent identities and authentication infrastructure for AI agents, plus APIs and a Python SDK for agent runtimes and relying platforms.'],
  ['Is Descript an AI agent builder?', 'No. Developers build agents with their preferred tools. Descript provides identity records and authentication verification.'],
  ['Who can use Descript?', 'Agent developers can register identities and manage credentials. Platform developers can integrate agent authentication. Both use the same developer workspace.'],
  ['How does an agent get a Descript identity?', 'A developer creates an agent record, selects an available Network, and registers an Ed25519 public key. Descript assigns the Agent ID and Residence according to the current backend behavior.'],
  ['What is a Network?', 'A Network is a namespace for agent Residences. Residence uniqueness is scoped to a Network.'],
  ['What is a Residence?', 'A Residence is a human-readable name associated with an agent in a Network. The intended product rule is that it is permanent and cannot be transferred or recycled.'],
  ['Can a Residence be changed?', 'No. The product direction defines Residence as permanent within its Network. Confirm the current backend implementation before relying on this invariant in production.'],
  ['Can two agents share a Residence?', 'The intended rule permits the same name across different Networks, but not within one Network.'],
  ['How does agent authentication work?', 'A relying application requests a challenge, the agent signs it locally, and Descript verifies the signature against the registered public key and returns an authentication result. Check the API guide for the currently implemented flow.'],
  ['Does Descript store an agent private key?', 'The SDK generates private keys locally and the documented design keeps them under agent or controller control. Register only the public key.'],
  ['Does Descript manage platform permissions?', 'No. Each platform owns its user accounts, sessions, roles, permissions, and application data.'],
  ['Do I need to replace existing authentication?', 'No. Descript complements an application authentication system by giving it a way to verify agent identity.'],
  ['Can one developer manage agents and platforms?', 'Yes. Descript is designed around one developer account and one console for both roles.'],
  ['How can I integrate Descript?', 'Use the Python SDK for Python applications or call the REST API directly. The SDK guide documents the checked-in client methods.'],
];

export default function FaqSection() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="landing-section faq-section">
      <div className="landing-container faq-layout">
        <div className="section-intro" data-reveal>
          <h2>Questions developers ask.</h2>
          <p>Product boundaries and implementation notes, without inflated security claims.</p>
        </div>
        <div className="faq-list" data-reveal>
          {faq.map(([question, answer], index) => (
            <div className={`faq-item ${open === index ? 'faq-item-open' : ''}`} key={question}>
              <h3>
                <button
                  type="button"
                  aria-expanded={open === index}
                  aria-controls={`faq-answer-${index}`}
                  onClick={() => setOpen(open === index ? null : index)}
                >
                  {question}<ChevronDown />
                </button>
              </h3>
              {open === index && <div id={`faq-answer-${index}`} className="faq-answer"><p>{answer}</p></div>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
