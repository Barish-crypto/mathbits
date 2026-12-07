import { INTELLIGENCE, KNOWLEDGE, OPS, PRODUCE, type NavLink } from "@/lib/navGroups";

function NavGroup({ title, links }: { title: string; links: NavLink[] }) {
  return (
    <div className="flex items-center gap-1">
      <span className="px-2 text-[10px] uppercase tracking-[0.18em] text-gray-500">{title}</span>
      {links.map((l) => (
        <a
          key={l.href}
          href={l.href}
          className="text-gray-300 hover:text-white px-2 py-1.5 rounded-lg text-sm whitespace-nowrap"
        >
          {l.label}
        </a>
      ))}
    </div>
  );
}

export function AppNav() {
  return (
    <nav className="bg-gray-800 border-b border-gray-700 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6 min-w-0">
          <a href="/knowledge" className="text-xl font-bold text-white shrink-0">
            AI Knowledge Universe
          </a>
          <div className="hidden lg:flex items-center gap-4 overflow-x-auto">
            <NavGroup title="Knowledge" links={KNOWLEDGE} />
            <span className="text-gray-700">|</span>
            <NavGroup title="Produce" links={PRODUCE} />
            <span className="text-gray-700">|</span>
            <NavGroup title="Intelligence" links={INTELLIGENCE} />
            <span className="text-gray-700">|</span>
            <NavGroup title="Ops" links={OPS} />
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-sm text-gray-400">M30.1</span>
        </div>
      </div>
      <div className="lg:hidden max-w-7xl mx-auto px-4 pb-3 flex flex-wrap gap-y-2 gap-x-3 text-sm">
        <NavGroup title="Knowledge" links={KNOWLEDGE} />
        <NavGroup title="Produce" links={PRODUCE} />
        <NavGroup title="Intel" links={INTELLIGENCE} />
        <NavGroup title="Ops" links={OPS} />
      </div>
    </nav>
  );
}
