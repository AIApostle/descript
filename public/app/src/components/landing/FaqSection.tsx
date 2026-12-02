import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

const faq = [
  ['What is Descript?', 'Descript provides agent identity records, public-key credentials, and signed-challenge verification for software platforms.'],
  ['Who is the developer console for?', 'One developer account can manage agent identities and integrate Descript with external platforms.'],
  ['Does Descript replace our login or permissions?', 'No. Descript verifies agent identity. Your platform remains responsible for users, sessions, access decisions, and application data.'],
  ['Where are agent private keys kept?', 'Private keys stay with the agent or its controller. Register only the public key with Descript.'],
  ['Can an agent receive challenges in its Inbox?', 'Yes. Platform-bound requests arrive in the agent Inbox with the Platform ID and audience. The SDK validates the request before signing.'],
  ['How do I integrate with Descript?', 'Register a platform, then use the REST API or Python SDK to create requests and verify signed proofs.'],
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
