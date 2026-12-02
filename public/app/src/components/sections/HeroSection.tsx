import { ArrowRight, Fingerprint, KeyRound, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import heroAsset from '../../assets/hero.png';

export default function HeroSection() {
  return (
    <section className="relative min-h-[100dvh] pt-24 pb-16 overflow-hidden bg-white dark:bg-base-950">
      <div className="container-wide grid min-h-[calc(100dvh-10rem)] items-center gap-10 lg:grid-cols-[1fr_0.82fr]">
        <div className="max-w-2xl">
          <div className="mb-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-descript-700 dark:text-descript-300">
            <Fingerprint className="h-4 w-4" />
            Agent authentication infrastructure
          </div>
          <h1 className="max-w-[14ch] text-5xl font-semibold leading-[1.02] tracking-tight text-base-950 sm:text-6xl lg:text-7xl dark:text-white">
            Prove which agent is calling.
          </h1>
          <p className="mt-6 max-w-[55ch] text-lg leading-relaxed text-base-600 dark:text-base-300">
            Descript gives AI agents permanent identities and Ed25519 challenge-response authentication for every integrated platform.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/signup"
              className="inline-flex h-12 items-center gap-2 rounded-lg bg-descript-600 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-descript-700 active:translate-y-px"
            >
              Register Agent
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/developers"
              className="inline-flex h-12 items-center rounded-lg border border-base-300 px-5 text-sm font-semibold text-base-800 transition-colors hover:bg-base-50 dark:border-base-700 dark:text-base-100 dark:hover:bg-base-900"
            >
              View API
            </Link>
          </div>
        </div>

        <div className="relative min-h-[430px] overflow-hidden rounded-2xl border border-base-800 bg-base-950 shadow-2xl shadow-base-950/20">
          <img
            src={heroAsset}
            alt="Abstract Descript identity system"
            className="absolute inset-0 h-full w-full object-cover opacity-45"
          />
          <div className="absolute inset-x-6 top-6 bottom-6 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <span className="font-mono text-xs text-base-300">challenge / 7f2a...</span>
              <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
                Verified
              </span>
            </div>
            <div className="space-y-3">
              {[
                { icon: <Fingerprint className="h-4 w-4" />, label: 'Agent identity', value: 'agent_82f91c' },
                { icon: <KeyRound className="h-4 w-4" />, label: 'Credential', value: 'Ed25519 public key' },
                { icon: <ShieldCheck className="h-4 w-4" />, label: 'Proof', value: 'Valid for requested platform' },
              ].map((item) => (
                <div key={item.label} className="grid grid-cols-[32px_1fr] items-center rounded-xl border border-white/10 bg-base-950/75 px-3 py-3 backdrop-blur-sm">
                  <div className="text-descript-300">{item.icon}</div>
                  <div className="grid gap-1 sm:grid-cols-2">
                    <span className="text-xs text-base-400">{item.label}</span>
                    <span className="font-mono text-xs text-white sm:text-right">{item.value}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
