import type { ReactNode } from 'react';

export const journeyPrimary = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-cyan-300 px-4 py-2.5 font-semibold text-slate-950 hover:bg-cyan-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 disabled:opacity-50';
export const journeySecondary = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-sky-300/30 px-4 py-2.5 font-semibold text-sky-100 hover:bg-sky-300/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 disabled:opacity-50';

export function JourneyCard({ title, steps, step, children }: { title: string; steps: readonly string[]; step: number; children: ReactNode }) {
  return <section aria-label={title} className="grid min-h-full min-w-0 place-items-center bg-slate-950 p-3 sm:p-6">
    <div className="w-full max-w-xl rounded-3xl border border-cyan-300/20 bg-slate-900/90 p-4 shadow-xl shadow-black/25 sm:p-7 [overflow-wrap:anywhere]">
      <h1 className="text-xl font-semibold text-white sm:text-2xl">{title}</h1>
      <ol aria-label="Các bước" className="my-5 flex flex-wrap gap-2">
        {steps.map((label, index) => <li key={label} aria-current={step === index ? 'step' : undefined}
          className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${step === index ? 'border-cyan-300/60 bg-cyan-300/15 text-cyan-100' : 'border-white/10 text-slate-300'}`}>
          <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${step === index ? 'bg-cyan-300 text-slate-950' : 'bg-slate-800'}`}>{index < step ? '✓' : index + 1}</span>{label}
        </li>)}
      </ol>
      <div key={step} className="journey-step min-w-0 space-y-4 text-sm text-slate-200">{children}</div>
    </div>
  </section>;
}
