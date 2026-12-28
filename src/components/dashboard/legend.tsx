import { STATUS, TYPE, TYPES } from "@/lib/meta";

export function Legend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-soft">
      {TYPES.map((t) => {
        const Icon = TYPE[t].icon;
        return (
          <span key={t} className="inline-flex items-center gap-1.5">
            <Icon size={13} style={{ color: TYPE[t].color }} aria-hidden /> {TYPE[t].label}
          </span>
        );
      })}
      <span className="hidden h-4 w-px bg-line sm:block" />
      {Object.values(STATUS).map((s) => (
        <span key={s.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: s.color }} /> {s.label}
        </span>
      ))}
    </div>
  );
}
