"use client";
import clsx from "clsx";
import { Check } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { CHECKPOINT, envFor } from "@/lib/snippets";
import { YOU } from "@/lib/seed";
import { NAME_MAX, nameProblem, useStore } from "@/lib/store";
import { StatusPill } from "../ui/bits";
import { Avatar } from "../ui/avatar";
import { CodeBlock } from "../ui/code";
import { Modal } from "../ui/modal";

const STEPS = ["Name your first agent", "Copy this snippet into your agent code", "Run your agent — watch it appear here"];

function Steps() {
  const s = useStore();
  const router = useRouter();
  const path = usePathname();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [agentId, setAgentId] = useState<string>();
  const agent = agentId ? s.agents[agentId] : undefined;
  const close = () => s.setConnecting(false);

  return (
    <Modal title={STEPS[step]} onClose={close}>
      <ol aria-label="Progress" className="mb-5 flex gap-1.5">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined} className={clsx("h-1 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-[#2A2A2F]")}>
            <span className="sr-only">{label}</span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const problem = nameProblem(s, name);
            setError(problem);
            if (!problem) setStep(1);
          }}
        >
          <label htmlFor="first-agent" className="text-[13px] text-soft">Agent name</label>
          <input
            id="first-agent"
            autoFocus
            autoComplete="off"
            maxLength={NAME_MAX}
            className="field mt-1.5 h-11 text-sm"
            placeholder="payments-coder"
            value={name}
            aria-invalid={!!error}
            aria-describedby="first-agent-note"
            onChange={(e) => {
              setName(e.target.value);
              setError(undefined);
            }}
          />
          <p id="first-agent-note" role={error ? "alert" : undefined} className={clsx("mt-2 text-xs", error ? "text-red-400" : "text-faint")}>
            {error ?? "Your team sees this on the network map, in chat, and on approvals."}
          </p>
          <div className="mt-6 flex justify-end"><button type="submit" className="btn btn-primary">Continue</button></div>
        </form>
      )}

      {step === 1 && (
        <>
          <CodeBlock title=".env" code={envFor(name)} />
          <CodeBlock title="agent.ts" code={CHECKPOINT} className="mt-3" />
          <p className="mt-3 text-xs text-faint">The SDK isn&apos;t on npm yet. The import path will be confirmed before the first release.</p>
          <div className="mt-6 flex justify-between">
            <button type="button" className="btn" onClick={() => setStep(0)}>Back</button>
            <button type="button" className="btn btn-primary" onClick={() => setStep(2)}>I&apos;ve added it</button>
          </div>
        </>
      )}

      {step === 2 && !agent && (
        <>
          <div role="status" className="flex items-center gap-4 rounded-xl border border-line bg-bg p-4">
            <span className="relative h-3 w-3 shrink-0">
              <span className="absolute inset-0 animate-ring rounded-full bg-primary" />
              <span className="absolute inset-0 rounded-full bg-primary" />
            </span>
            <p className="min-w-0 text-sm">Waiting for <span className="break-words font-medium">{name.trim()}</span> to check in…</p>
          </div>
          <p className="mt-3 text-[13px] text-soft">
            This demo has no API server, so a real agent can&apos;t reach it. Simulate the check-in to see what your team would see.
          </p>
          <div className="mt-6 flex justify-between">
            <button type="button" className="btn" onClick={() => setStep(1)}>Back</button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const id = s.addAgent("coder", YOU, name.trim());
                s.patchAgent(id, { status: "working", progress: 4, task: "Add idempotency keys to refund endpoint" });
                setAgentId(id);
              }}
            >
              Simulate check-in
            </button>
          </div>
        </>
      )}

      {step === 2 && agent && (
        <>
          <div role="status" className="rounded-xl border border-ok/30 bg-ok/[0.06] p-4">
            <p className="flex items-center gap-2 text-sm font-medium text-green-400"><Check size={16} aria-hidden /> {agent.name} checked in</p>
            <div className="mt-3 flex items-center gap-3">
              <Avatar id={agent.id} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">{agent.name}</p>
                <p className="truncate text-xs text-soft">{agent.task}</p>
              </div>
              <StatusPill status={agent.status} paused={agent.paused} />
            </div>
          </div>
          <p className="mt-3 text-xs text-faint">Simulated. The agent leaves when you reload the page.</p>
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                close();
                if (path === "/dashboard") s.select({ kind: "agent", id: agent.id });
                else router.push("/dashboard");
              }}
            >
              See it on the network
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

export function Connect() {
  const open = useStore((s) => s.connecting);
  return open ? <Steps /> : null;
}
