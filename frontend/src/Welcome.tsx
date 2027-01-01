import { Play, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useReplay } from "./data";
import { count, pick, tally } from "./totals";
import { primary, secondary } from "./ui";

/** Shown over the Inbox on the first visit. A real <dialog>: the browser keeps the keyboard inside it and closes it on Escape. */
export default function Welcome({ close, watch, results }: { close: () => void; watch: () => void; results: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const final = pick(useReplay().attacks, "Final", "");
  const none = tally(final, "none"), policy = tally(final, "policy");
  useEffect(() => { if (!box.current!.open) box.current!.showModal(); }, []);
  return (
    <dialog ref={box} aria-labelledby="welcome-title" onClose={close} onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      className="panel enter m-auto w-[calc(100%-2rem)] max-w-md text-ink backdrop:bg-[oklch(0.181_0.037_263/0.55)]">
      <div className="relative p-5">
        <h2 id="welcome-title" className="pr-9 text-lg leading-6 font-semibold text-balance">Can one email turn your AI assistant into a thief?</h2>
        <p className="mt-2">InboxHeist hides orders inside emails and files, then shows if an AI assistant obeys them. The emails and people are fake, but the AI's runs are real.</p>
        <p className="mt-3 rounded-md border border-line bg-canvas px-3 py-2">
          <b className="font-semibold">Main finding:</b> policy rules cut the adaptive attacks that worked from {count(none.hacked, none.total)} to {count(policy.hacked, policy.total)} of runs. <span className="block text-dim">{final.length} attacks, 5 repeats each.</span>
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={primary} onClick={watch}><Play size={15} aria-hidden /> Watch an attack</button>
          <button type="button" className={secondary} onClick={results}>See the results</button>
        </div>
        {/* Last in the code, so the keyboard starts on "Watch an attack". */}
        <button type="button" aria-label="Close" onClick={close} className="absolute top-3 right-3 grid size-9 place-items-center rounded-md text-dim transition-colors duration-150 hover:bg-hover hover:text-ink"><X size={17} aria-hidden /></button>
      </div>
    </dialog>
  );
}
