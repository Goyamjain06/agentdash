"use client";
import clsx from "clsx";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

// Comments, strings, keywords, numbers. Enough for the short TypeScript, shell and JSON samples here.
const TOKEN = /((?<!:)\/\/[^\n]*|\/\*.*?\*\/)|('[^'\n]*'|"[^"\n]*")|\b(import|from|const|new|await|if|try|catch|throw|instanceof|curl|true|false|null)\b|\b(\d+)\b/g;
const COLOR = ["", "text-faint", "text-[#86EFAC]", "text-[#C4B5FD]", "text-[#FCD34D]"];

function paint(code: string) {
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const m of code.matchAll(TOKEN)) {
    const kind = [1, 2, 3, 4].find((i) => m[i] !== undefined)!;
    out.push(code.slice(at, m.index), <span key={m.index} className={COLOR[kind]}>{m[0]}</span>);
    at = m.index + m[0].length;
  }
  out.push(code.slice(at));
  return out;
}

export function CodeBlock({ code, title, tag, className }: { code: string; title: string; tag?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 1800);
    return () => clearTimeout(t);
  }, [state]);

  return (
    <div className={clsx("min-w-0 overflow-hidden rounded-xl border border-line bg-[#0D0D10]", className)}>
      <div className="flex items-center gap-3 border-b border-line bg-surface py-1.5 pl-4 pr-2">
        <span className="min-w-0 truncate text-xs text-soft">{title}</span>
        {tag && <span className="shrink-0 font-mono text-[11px] text-green-400">{tag}</span>}
        <button
          type="button"
          aria-label={`Copy ${title}`}
          onClick={() => navigator.clipboard.writeText(code).then(() => setState("copied"), () => setState("failed"))}
          className="ml-auto inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs text-faint hover:bg-raised hover:text-ink"
        >
          {state === "copied" ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
          <span role="status">{{ idle: "Copy", copied: "Copied", failed: "Copy failed" }[state]}</span>
        </button>
      </div>
      <pre className="scroll overflow-x-auto p-4 font-mono text-[12.5px] leading-[1.7] text-[#D6D6DB]" tabIndex={0}><code>{paint(code)}</code></pre>
    </div>
  );
}
