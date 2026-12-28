"use client";
import { useState } from "react";

/** A titled chart with the same numbers available as a table. */
export function ChartCard({
  title,
  note,
  head,
  rows,
  children,
  className = "",
}: {
  title: string;
  note?: string;
  head: string[];
  rows: (string | number)[][];
  children: React.ReactNode;
  className?: string;
}) {
  const [table, setTable] = useState(false);
  return (
    <section aria-label={title} className={`card min-w-0 p-4 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-medium">{title}</h2>
          {note && <p className="mt-0.5 text-xs text-faint">{note}</p>}
        </div>
        <button type="button" aria-pressed={table} onClick={() => setTable(!table)} className="shrink-0 text-xs text-faint hover:text-ink">
          {table ? "Show chart" : "Show table"}
        </button>
      </div>
      {table ? (
        <div className="scroll max-h-[260px] overflow-auto" tabIndex={0}>
          <table className="w-full text-left text-[13px]">
            <thead className="sticky top-0 bg-surface text-xs text-faint">
              <tr>{head.map((h) => <th key={h} className="pb-2 pr-4 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r[0]} className="border-t border-line">
                  {r.map((c, i) => <td key={i} className="py-1.5 pr-4 tabular-nums text-soft">{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}
