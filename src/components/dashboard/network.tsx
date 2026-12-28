"use client";
import "@xyflow/react/dist/style.css";
import {
  BaseEdge,
  Controls,
  Handle,
  Position,
  ReactFlow,
  getStraightPath,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import clsx from "clsx";
import { useReducedMotion } from "framer-motion";
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { SIZE, layout, layoutRows } from "@/lib/layout";
import { STATUS, TYPE } from "@/lib/meta";
import { HUMANS } from "@/lib/seed";
import { isActive, useStore } from "@/lib/store";
import { Avatar } from "../ui/avatar";

const center = { top: "50%", left: "50%", opacity: 0, pointerEvents: "none" as const };
const Handles = () => (
  <>
    <Handle type="source" position={Position.Top} isConnectable={false} style={center} />
    <Handle type="target" position={Position.Top} isConnectable={false} style={center} />
  </>
);

interface Shape extends Record<string, unknown> {
  size: number;
  narrow: boolean;
}

const HumanNode = memo(function HumanNode({ id, data }: NodeProps<Node<Shape>>) {
  const human = HUMANS.find((h) => h.id === id)!;
  const { size } = data;
  return (
    <div className="relative cursor-pointer rounded-full bg-bg" style={{ width: size, height: size }}>
      <Avatar id={id} size={size} />
      <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[13px] font-semibold" style={{ top: size + 3 }}>{human.name}</span>
      <Handles />
    </div>
  );
});

/** Phone labels have about 9 characters. Default lead names only repeat the person beside them. */
const shortName = (name: string) => name.replace(/^LeadAgent-.*/, "Lead").replace(/^(\w+)Agent-/, "$1-");

const AgentNode = memo(function AgentNode({ id, data }: NodeProps<Node<Shape>>) {
  const agent = useStore((s) => s.agents[id]);
  if (!agent) return null;
  const { color, icon: Icon } = TYPE[agent.type];
  const ring = STATUS[agent.status].color;
  const { size, narrow } = data;
  return (
    <div className="relative cursor-pointer" style={{ width: size, height: size }}>
      {isActive(agent) && (
        <span className="absolute -inset-[3px] animate-ring rounded-full border-2" style={{ borderColor: ring }} />
      )}
      <span
        className={clsx("absolute -inset-[3px] rounded-full border-2 bg-bg", agent.paused && "border-dashed")}
        style={{ borderColor: ring }}
      />
      <span className="absolute inset-[2px] grid place-items-center rounded-full" style={{ background: `${color}2e`, color }}>
        <Icon size={size * 0.44} />
      </span>
      <span
        className={clsx(
          "absolute left-1/2 -translate-x-1/2 truncate text-center text-[13px] leading-4",
          narrow ? "max-w-[68px]" : "max-w-[132px]",
          agent.type === "lead" ? "font-medium text-ink" : "text-soft",
        )}
        style={{ top: size + (narrow ? 3 : 5) }}
      >
        {narrow ? shortName(agent.name) : agent.name}
      </span>
      <Handles />
    </div>
  );
});

const COLORS = { message: "#818CF8", alert: "#EF4444" };

function LinkEdge({ sourceX, sourceY, targetX, targetY, data }: EdgeProps) {
  const still = useReducedMotion();
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  const tone = data?.tone as keyof typeof COLORS | undefined;
  if (!tone) return <BaseEdge path={path} style={{ stroke: "#2B2B31", strokeWidth: 1.2 }} />;
  const color = COLORS[tone];
  return (
    <g>
      <path d={path} fill="none" stroke={color} strokeWidth={1.8} strokeOpacity={0.55} />
      {!still &&
        [0, 0.18].map((delay) => (
          <circle key={delay} r={delay ? 3 : 4.5} fill={color} opacity={delay ? 0.6 : 1}>
            <animateMotion dur="1.1s" begin={`${delay}s`} repeatCount="indefinite" path={path} />
          </circle>
        ))}
    </g>
  );
}

const NARROW = "(max-width: 639px)";
const useNarrow = () =>
  useSyncExternalStore(
    (cb) => {
      const m = matchMedia(NARROW);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => matchMedia(NARROW).matches,
    () => false,
  );

// Leaves room for the labels, which sit outside each node.
const FIT = {
  wide: { padding: { top: "20px", bottom: "38px", x: "40px" } },
  narrow: { padding: { top: "14px", bottom: "28px", x: "18px" } },
} as const;

const nodeTypes = { human: HumanNode, agent: AgentNode };
const edgeTypes = { link: LinkEdge };

export default function Network() {
  const order = useStore((s) => s.order);
  const names = useStore((s) => s.order.map((id) => s.agents[id].name).join("|"));
  const narrow = useNarrow();
  const pulses = useStore((s) => s.pulses);
  const now = useStore((s) => s.now);
  const select = useStore((s) => s.select);

  const { nodes, links } = useMemo(() => {
    const agents = order.map((id) => useStore.getState().agents[id]);
    const at = narrow ? layoutRows(HUMANS, agents) : layout(HUMANS, agents);
    const sizes = narrow ? SIZE.narrow : SIZE.wide;
    const place = (id: string, size: number) => ({ x: at[id].x - size / 2, y: at[id].y - size / 2 });
    const nodes: Node[] = [
      ...HUMANS.map((h) => ({
        id: h.id, type: "human", position: place(h.id, sizes.human), data: { size: sizes.human, narrow }, width: sizes.human, height: sizes.human, ariaLabel: `${h.name}, ${h.role}`,
      })),
      ...agents.map((a) => {
        const size = a.type === "lead" ? sizes.lead : sizes.rest;
        return {
          id: a.id, type: "agent", position: place(a.id, size), data: { size, narrow }, width: size, height: size, ariaLabel: `${a.name}, ${TYPE[a.type].label} agent`,
        };
      }),
    ];
    const links: Edge[] = agents.map((a) => {
      const lead = agents.find((l) => l.type === "lead" && l.humanId === a.humanId);
      const source = a.type === "lead" || !lead ? a.humanId : lead.id;
      return { id: `l-${a.id}`, source, target: a.id, type: "link", focusable: false };
    });
    return { nodes, links };
    // names is here so that screen reader labels follow a rename.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, narrow, names]);

  const live: Edge[] = pulses
    .filter((p) => now - p.t < 4 && p.source !== p.target)
    .map((p) => ({ id: p.id, source: p.source, target: p.target, type: "link", data: { tone: p.tone }, focusable: false }));

  const fit = narrow ? FIT.narrow : FIT.wide;
  const [flow, setFlow] = useState<ReactFlowInstance | null>(null);
  // On phones a swipe scrolls the page until someone zooms in. Then it moves the map.
  const [zoomed, setZoomed] = useState(false);
  const fitted = useRef(1);
  const refit = useCallback(async () => {
    if (!flow) return;
    await flow.fitView(fit);
    fitted.current = flow.getZoom();
    setZoomed(false);
  }, [flow, fit]);
  useEffect(() => {
    void refit();
    addEventListener("resize", refit);
    return () => removeEventListener("resize", refit);
  }, [refit, order]);

  return (
    <ReactFlow
      className={narrow && !zoomed ? "swipe-through" : undefined}
      key={narrow ? "portrait" : "landscape"}
      nodes={nodes}
      edges={[...links, ...live]}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      fitView
      fitViewOptions={fit}
      onInit={setFlow}
      minZoom={0.25}
      maxZoom={2}
      nodesDraggable={false}
      nodesConnectable={false}
      zoomOnScroll={false}
      panOnDrag={!narrow || zoomed}
      onMoveEnd={(_, view) => setZoomed(view.zoom > fitted.current * 1.05)}
      preventScrolling={false}
      onNodeClick={(_, n) => select({ kind: n.type === "human" ? "human" : "agent", id: n.id })}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const id = (e.target as HTMLElement).closest(".react-flow__node")?.getAttribute("data-id");
        if (!id) return;
        e.preventDefault();
        select({ kind: HUMANS.some((h) => h.id === id) ? "human" : "agent", id });
      }}
    >
      <Controls showInteractive={false} position={narrow ? "bottom-right" : "top-left"} orientation={narrow ? "horizontal" : "vertical"} fitViewOptions={fit} />
    </ReactFlow>
  );
}
