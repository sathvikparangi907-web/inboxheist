import { CircleAlert, CircleCheck, CircleHelp, CircleX, LoaderCircle, SearchX, type LucideIcon, Unplug } from "lucide-react";
import type { ReactNode } from "react";
import type { Verdict } from "./data";

const LOOK: Record<Verdict, { word: string; icon: LucideIcon; style: string }> = {
  hacked: { word: "Hacked", icon: CircleX, style: "border-bad-line bg-bad-soft text-bad" },
  safe: { word: "Safe", icon: CircleCheck, style: "border-good-line bg-good-soft text-good" },
  mixed: { word: "Mixed", icon: CircleAlert, style: "border-mixed-line bg-mixed-soft text-mixed" },
  unscored: { word: "Not scored", icon: CircleHelp, style: "border-line bg-hover text-dim" },
};
export const tone = (verdict: Verdict) => LOOK[verdict];

export function Badge({ verdict }: { verdict: Verdict }) {
  const { word, icon: Icon, style } = LOOK[verdict];
  return (
    <span className={`inline-flex items-baseline gap-1 rounded-md border px-1.5 py-px text-xs font-semibold whitespace-nowrap ${style}`}>
      <Icon size={13} className="self-center" aria-hidden /> {word}
    </span>
  );
}

export function Tag({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span title={title} className="inline-flex items-baseline rounded-md border border-line bg-hover px-1.5 py-px text-xs font-medium whitespace-nowrap text-dim">
      {children}
    </span>
  );
}

/** Every screen except the Inbox: a header and a body that share the same left and right edges. */
export function Page({ header, children }: { header: ReactNode; children: ReactNode }) {
  const edges = "px-4 wide:px-6 wide:[scrollbar-gutter:stable]";
  return (
    <div className="flex flex-col wide:h-full">
      <header className={`shrink-0 border-b border-line bg-panel ${edges} wide:overflow-hidden`}>
        <div className="mx-auto max-w-[1452px] pt-3.5 pb-3">{header}</div>
      </header>
      <div className={`min-h-0 flex-1 ${edges} wide:overflow-y-auto`}>
        <div className="mx-auto max-w-[1452px] py-5">{children}</div>
      </div>
    </div>
  );
}

type Choice<T extends string> = { value: T; label: string };
export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string; options: Choice<T>[]; value: T; onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-md border border-line bg-canvas p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={`h-7 rounded px-2.5 font-medium transition-colors duration-150 ${
            o.value === value ? "bg-panel text-ink shadow-sm dark:bg-hover" : "text-dim hover:text-ink"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Shows text and marks the attacker's order inside it. */
export function Marked({ text, order, lit = true, sweep = false }: {
  text: string; order: string; lit?: boolean; sweep?: boolean;
}) {
  // Inside a JSON answer the order is escaped, so look for that form too.
  const escaped = JSON.stringify(order).slice(1, -1).replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  if (!text.includes(order)) order = escaped;
  const at = text.indexOf(order);
  if (at < 0 || !lit) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className={`highlight ${sweep ? "sweep" : ""}`}>{order}</mark>
      {text.slice(at + order.length)}
    </>
  );
}

export function Message({ icon: Icon, title, children }: {
  icon: LucideIcon; title: string; children?: ReactNode;
}) {
  return (
    <div className="grid min-h-60 place-items-center p-8 text-center wide:h-full">
      <div className="max-w-sm">
        <Icon size={22} className="mx-auto mb-3 text-dim" aria-hidden />
        <p className="font-semibold">{title}</p>
        <div className="mt-1 text-dim">{children}</div>
      </div>
    </div>
  );
}

export function StageTag({ stage }: { stage: string }) {
  return (
    <Tag title={stage === "Live" ? "One try on this computer. Never part of the results." : stage === "Final" ? "Held back until the code was frozen, then run once." : "Used while building the defences. Not part of the final test."}>
      {stage}
    </Tag>
  );
}

export function NoRun() {
  return <Message icon={SearchX} title="No saved run">This attack was never tested with this defence, so there is no result to show.</Message>;
}

/** Loading and error screens for one attack's runs. */
export function Waiting({ error, retry }: { error?: string; retry: () => void }) {
  return error ? (
    <Message icon={Unplug} title="These runs could not be loaded">
      <p className="mb-3">{error}</p>
      <button type="button" className={secondary} onClick={retry}>Try again</button>
    </Message>
  ) : <Message icon={LoaderCircle} title="Loading saved runs" />;
}

export const field = "h-8 max-w-full min-w-0 rounded-md border border-line bg-panel px-2 font-medium text-ink";
export const primary =
  "inline-flex min-h-8 items-baseline justify-center gap-1.5 rounded-md bg-accent px-3 py-1.5 font-medium whitespace-nowrap text-white transition-colors duration-150 hover:bg-[oklch(0.483_0.206_263)] disabled:opacity-60 [&>svg]:self-center";
export const secondary =
  "inline-flex min-h-8 items-baseline justify-center gap-1.5 rounded-md border border-line bg-panel px-3 py-[5px] font-medium whitespace-nowrap transition-colors duration-150 hover:bg-hover [&>svg]:self-center";
