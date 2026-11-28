import {
  ArrowDownRight,
  ArrowUpRight,
  BadgeCheck,
  BarChart3,
  Building2,
  ChevronRight,
  CircleHelp,
  FileCheck2,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

const metrics = [
  { label: 'Tax position overview', value: 'R 284,650', detail: 'Illustrative estimated liability', icon: BarChart3, trend: '+ 4.2%', positive: false },
  { label: 'Compliance status', value: 'On track', detail: 'Key filing dates monitored', icon: BadgeCheck, trend: 'Current', positive: true },
  { label: 'Documents reviewed', value: '128', detail: 'Sample records in this demo', icon: FileCheck2, trend: '+ 12 this month', positive: true },
];

const activity = [
  { title: 'Provisional tax review', type: 'Tax planning', date: '18 Nov 2026', status: 'Ready to review', amount: 'R 84,200' },
  { title: 'VAT reconciliation', type: 'Indirect tax', date: '14 Nov 2026', status: 'In progress', amount: 'R 32,480' },
  { title: 'Annual filing checklist', type: 'Compliance', date: '08 Nov 2026', status: 'On track', amount: '—' },
];

export function PublicDemo() {
  return (
    <div className="min-h-screen bg-[#f5f7f4] text-[#152923]">
      <div className="border-b border-[#dce6df] bg-[#eaf3ed] px-4 py-2.5 text-center text-xs font-medium tracking-wide text-[#355c4c] sm:text-sm">
        Public demo · Sample figures only · No sign-in required
      </div>

      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <a href="#top" aria-label="Ilitha Fintech home" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#173c30] text-white"><Building2 size={20} aria-hidden="true" /></span>
          <span>
            <span className="block font-[family-name:var(--font-display)] text-base font-semibold tracking-tight">ILITHA <span className="text-[#4e806b]">FINTECH</span></span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-[#71847a]">ZAtax compliance</span>
          </span>
        </a>
        <nav aria-label="Main navigation" className="hidden items-center gap-8 text-sm font-medium text-[#64766d] md:flex">
          <a className="transition hover:text-[#173c30]" href="#overview">Overview</a>
          <a className="transition hover:text-[#173c30]" href="#activity">Activity</a>
          <a className="transition hover:text-[#173c30]" href="#security">Security</a>
        </nav>
        <a href="mailto:info@ilithafintech.co.za" className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#173c30] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#245441] focus:outline-none focus:ring-2 focus:ring-[#173c30] focus:ring-offset-2">
          Contact us <ChevronRight size={16} aria-hidden="true" />
        </a>
      </header>

      <main id="top" className="mx-auto max-w-7xl px-5 pb-16 sm:px-8">
        <section className="grid items-center gap-10 pb-12 pt-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:pb-16 lg:pt-16">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#d6e4da] bg-white/70 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#4e806b]">
              <Sparkles size={14} aria-hidden="true" /> Tax clarity, made practical
            </div>
            <h1 className="max-w-2xl font-[family-name:var(--font-display)] text-4xl font-semibold leading-[1.08] tracking-[-0.045em] text-[#152923] sm:text-5xl lg:text-6xl">
              A clearer view of your tax picture.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-[#667970] sm:text-lg">
              Explore how ZAtax brings compliance tasks, tax estimates and document reviews into one calm, easy-to-follow workspace.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a href="#overview" className="inline-flex items-center gap-2 rounded-full bg-[#173c30] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#245441] focus:outline-none focus:ring-2 focus:ring-[#173c30] focus:ring-offset-2">
                Explore the demo <ChevronRight size={17} aria-hidden="true" />
              </a>
              <span className="inline-flex items-center gap-2 text-sm text-[#72857b]"><LockKeyhole size={15} aria-hidden="true" /> Read-only preview</span>
            </div>
            <p className="mt-6 max-w-lg text-xs leading-5 text-[#829188]">This public experience uses fictional sample information. It is not connected to a taxpayer account or live SARS filing service.</p>
          </div>

          <div id="overview" className="rounded-[1.6rem] border border-[#e0e8e2] bg-white p-5 shadow-[0_24px_70px_-36px_rgba(27,62,46,0.28)] sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#829188]">Illustrative snapshot</p>
                <h2 className="mt-2 font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight">Business overview</h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef5ef] px-2.5 py-1 text-[11px] font-semibold text-[#47735d]"><span className="h-1.5 w-1.5 rounded-full bg-[#69a17c]" /> Sample data</span>
            </div>
            <div className="mt-7 flex items-end justify-between gap-4">
              <div>
                <p className="text-sm text-[#77877e]">Estimated tax position</p>
                <p className="mt-1 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight">R 284,650</p>
              </div>
              <div className="mb-1 flex items-center gap-1 rounded-full bg-[#fff3e8] px-2.5 py-1 text-xs font-semibold text-[#a5642e]"><ArrowUpRight size={14} aria-hidden="true" /> 4.2%</div>
            </div>
            <div className="mt-7 flex h-36 items-end gap-2 border-b border-l border-[#e6ede8] px-3 pb-2 sm:gap-3">
              {[38, 54, 44, 68, 58, 76, 63, 88, 73, 96, 81, 100].map((height, index) => (
                <div key={index} className="group flex h-full flex-1 items-end" aria-hidden="true">
                  <div className="w-full rounded-t-md bg-[#c9dfd0] transition-colors group-hover:bg-[#559273]" style={{ height: `${height}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[10px] font-medium uppercase tracking-wide text-[#9aa89f]"><span>Jan</span><span>Mar</span><span>May</span><span>Jul</span><span>Sep</span><span>Nov</span></div>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#f5f8f5] p-3.5"><p className="text-xs text-[#7c8c83]">Compliance tasks</p><p className="mt-1 text-lg font-semibold">8 <span className="text-xs font-medium text-[#87978e]">in view</span></p></div>
              <div className="rounded-xl bg-[#f5f8f5] p-3.5"><p className="text-xs text-[#7c8c83]">Next due date</p><p className="mt-1 text-lg font-semibold">14 Dec <span className="text-xs font-medium text-[#87978e]">2026</span></p></div>
            </div>
          </div>
        </section>

        <section aria-labelledby="highlights-heading" className="py-7">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#829188]">At a glance</p><h2 id="highlights-heading" className="mt-1 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight">A practical compliance overview</h2></div>
            <span className="hidden text-xs text-[#829188] sm:block">Illustrative figures · Not financial advice</span>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {metrics.map(({ label, value, detail, icon: Icon, trend, positive }) => (
              <article key={label} className="rounded-2xl border border-[#e0e8e2] bg-white p-5">
                <div className="flex items-center justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#edf4ef] text-[#47735d]"><Icon size={19} aria-hidden="true" /></span><span className={`inline-flex items-center gap-1 text-xs font-semibold ${positive ? 'text-[#568266]' : 'text-[#a5642e]'}`}>{positive ? <ArrowUpRight size={14} aria-hidden="true" /> : <ArrowDownRight size={14} aria-hidden="true" />}{trend}</span></div>
                <p className="mt-5 text-sm text-[#75867c]">{label}</p><p className="mt-1 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight">{value}</p><p className="mt-1 text-xs text-[#95a29a]">{detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="activity" className="grid gap-6 py-9 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="overflow-hidden rounded-2xl border border-[#e0e8e2] bg-white">
            <div className="flex items-center justify-between border-b border-[#edf1ee] px-5 py-4"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#829188]">Sample workspace</p><h2 className="mt-1 font-[family-name:var(--font-display)] text-lg font-semibold">Recent activity</h2></div><span className="rounded-full border border-[#e4ebe6] px-2.5 py-1 text-[11px] font-medium text-[#7c8d83]">Read only</span></div>
            <ul className="divide-y divide-[#edf1ee]">
              {activity.map((item) => <li key={item.title} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f2f6f3] text-[#6e8c79]"><FileCheck2 size={17} aria-hidden="true" /></span><div className="min-w-0"><p className="truncate text-sm font-semibold text-[#294136]">{item.title}</p><p className="mt-0.5 text-xs text-[#89978f]">{item.type} · {item.date}</p></div></div><div className="ml-12 flex items-center gap-4 sm:ml-0"><span className="hidden rounded-full bg-[#f2f6f3] px-2.5 py-1 text-[11px] font-medium text-[#64806e] sm:inline-flex">{item.status}</span><span className="min-w-[72px] text-right text-sm font-semibold text-[#3a5447]">{item.amount}</span></div></li>)}
            </ul>
          </div>
          <aside id="security" className="rounded-2xl bg-[#173c30] p-6 text-white">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-[#b9d6c2]"><ShieldCheck size={21} aria-hidden="true" /></span>
            <h2 className="mt-5 font-[family-name:var(--font-display)] text-xl font-semibold">Built with care for sensitive work.</h2>
            <p className="mt-3 text-sm leading-6 text-[#d0dfd5]">This public demo is isolated from private account data and operational actions. No sign-in, uploads, submissions or account changes are available here.</p>
            <div className="mt-5 border-t border-white/15 pt-4 text-xs leading-5 text-[#b8cec0]">For private tax information and production workflows, use an authorised secure channel.</div>
            <a href="mailto:info@ilithafintech.co.za" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white focus:outline-none focus:ring-2 focus:ring-white">Questions about ZAtax? <CircleHelp size={15} aria-hidden="true" /></a>
          </aside>
        </section>
      </main>

      <footer className="border-t border-[#e0e8e2] bg-white/60">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-5 text-xs text-[#829188] sm:flex-row sm:items-center sm:justify-between sm:px-8"><span>© 2026 Ilitha Fintech Operations (Pty) Ltd</span><span>Public demonstration only · Sample information is illustrative</span></div>
      </footer>
    </div>
  );
}
