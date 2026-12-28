import clsx from "clsx";
import type { DiffLine } from "@/lib/types";

export function DiffView({ file, diff, className }: { file: string; diff: DiffLine[]; className?: string }) {
  return (
    <div className={clsx("overflow-hidden rounded-lg border border-line bg-bg", className)}>
      <p className="border-b border-line px-3 py-1.5 font-mono text-[11px] text-soft">{file}</p>
      <pre className="scroll overflow-x-auto py-1.5 font-mono text-[11.5px] leading-[1.65]">
        <code className="block w-max min-w-full">
          {diff.map((l, i) => (
            <span
              key={i}
              className={clsx(
                "block px-3",
                l.kind === "add" && "bg-ok/10 text-green-300",
                l.kind === "del" && "bg-bad/10 text-red-300",
                l.kind === "ctx" && "text-soft",
              )}
            >
              {l.kind === "add" ? "+ " : l.kind === "del" ? "- " : "  "}
              {l.text}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
