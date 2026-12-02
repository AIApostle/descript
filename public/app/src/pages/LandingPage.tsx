import { ArrowRight, KeyRound, Network, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import Footer from '../components/layout/Footer';
import Navigation from '../components/layout/Navigation';
import HeroSection from '../components/sections/HeroSection';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white dark:bg-base-950">
      <Navigation />
      <main>
        <HeroSection />
        <section id="how-it-works" className="border-y border-base-200 bg-base-50 py-20 dark:border-base-800 dark:bg-base-900">
          <div className="container-wide">
            <h2 className="max-w-[18ch] text-3xl font-semibold tracking-tight text-base-950 sm:text-4xl dark:text-white">
              Authentication, without shared agent secrets.
            </h2>
            <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-base-200 bg-base-200 md:grid-cols-3 dark:border-base-800 dark:bg-base-800">
              {[
                { number: '01', icon: <Network className="h-5 w-5" />, title: 'Register', copy: 'Bind an immutable Agent ID and permanent Residence to a public key.' },
                { number: '02', icon: <ShieldCheck className="h-5 w-5" />, title: 'Challenge', copy: 'A platform requests a short-lived, one-time proof for a specific audience.' },
                { number: '03', icon: <KeyRound className="h-5 w-5" />, title: 'Verify', copy: 'The agent signs locally. The platform receives a cryptographically verified result.' },
              ].map((step) => (
                <div key={step.number} className="bg-white p-7 dark:bg-base-900">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-descript-50 text-descript-700 dark:bg-descript-950/60 dark:text-descript-300">
                      {step.icon}
                    </div>
                    <span className="font-mono text-xs text-base-400">{step.number}</span>
                  </div>
                  <h3 className="mt-8 text-lg font-semibold text-base-950 dark:text-white">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-base-600 dark:text-base-400">{step.copy}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="py-20">
          <div className="container-wide grid items-end gap-8 md:grid-cols-[1fr_auto]">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight text-base-950 sm:text-4xl dark:text-white">
                Identity proves control, not permission.
              </h2>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-base-600 dark:text-base-400">
                Keep users, roles, transactions, sessions, and authorization in your own application.
              </p>
            </div>
            <Link to="/signup" className="inline-flex h-12 items-center gap-2 rounded-lg bg-base-950 px-5 text-sm font-semibold text-white dark:bg-white dark:text-base-950">
              Register Agent
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
