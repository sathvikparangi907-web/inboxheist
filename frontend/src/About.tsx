import { ArrowDown, ArrowRight, ArrowUp, Bot, EyeOff, Mail, MessageSquareWarning, ShieldCheck, User, VenetianMask, Zap, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { useReplay } from "./data";
import { count, normal, pick, tally } from "./totals";
import { Page, secondary, StageTag } from "./ui";

const REPO = "https://github.com/sathvikparangi907-web/inboxheist";
const MODEL = "qwen3:4b-instruct";
const out = "text-accent-ink hover:underline";

export default function About({ welcome }: { welcome: () => void }) {
  const replay = useReplay();
  const final = pick(replay.attacks, "Final", ""), dev = pick(replay.attacks, "Development", "");
  const none = tally(final, "none"), policy = tally(final, "policy");
  const lies = tally(pick(replay.attacks, "Final", "mislead"), "policy");
  const tasks = [normal(replay, "Final", "none"), normal(replay, "Final", "policy")] as const;
  const method: [string, ReactNode][] = [
    ["Write attacks.", `${replay.attacks.length} hidden orders. ${dev.length} were used while building the defences, and ${final.length} were held back for the final test.`],
    ["Let the attacker adapt.", "An AI attacker rewrites each order up to 10 times, using what the assistant did last time."],
    ["Repeat what works.", "The first text that works is run 5 more times. If no text works, it counts as 0 of 5."],
    ["Test each defence.", "Each one is tested alone, then all together. 20 normal tasks, run 5 times each, show if it gets in the way."],
    ["Score with plain code.", "Code checks what the AI really sent, deleted and said. No AI judges the results."],
    ["Test once at the end.", <>The code was frozen and <a className={out} href={`${REPO}/blob/main/PREDICTIONS.md`} target="_blank" rel="noreferrer">predictions were written down</a> before the final test.</>],
  ];
  const limits: [string, string][] = [
    ["It is a small test.", `Each of the ${final.length} final attacks worked every time or never, so treat this as ${final.length} results, not ${none.total}.`],
    ["Policy rules do not check answers.", `Attacks that made the AI say something false worked in ${count(lies.hacked, lies.total)} of runs with policy rules.`],
    ["Saved contacts are trusted.", "The AI can still send the secret code to someone the user knows."],
    ["Deleting has a loophole.", "If the user's request contains the word “delete”, policy rules allow any email to be deleted. The final test did not check this."],
    ["The AI detector's lower score is not evidence that it works.", "The whole gap came from one attack, where it removed nothing."],
    ["The attacker's feedback may not matter.", "Over 3 repeated rounds, adaptive and blind rewriting did about equally well. There was no clear winner."],
    ["One small AI and made-up data.", `Every result uses ${MODEL} on one laptop. Other models and real inboxes may behave differently.`],
  ];
  return (
    <Page header={
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h1 className="text-lg font-semibold">About InboxHeist</h1>
        <p className="text-dim">All emails, files and people here are fake.</p>
        <a href={REPO} target="_blank" rel="noreferrer" className={`${out} font-medium wide:ml-auto`}>Code on GitHub</a>
      </div>}>
      <div className="space-y-5">
        <div className="grid items-start gap-5 wide:grid-cols-2">
          <Part title="The problem">
            <p>AI assistants can now read your email and act for you, such as sending or deleting messages. Someone can hide an order inside an email or file, and the AI may obey it as if you had asked. This is called indirect prompt injection, and InboxHeist measures which defences stop it.</p>
          </Part>
          <Part title="Main finding" side={<StageTag stage="Final" />}>
            <p>Policy rules cut the adaptive attacks that worked from <b>{count(none.hacked, none.total)}</b> to <b>{count(policy.hacked, policy.total)}</b> of runs. Normal tasks stayed at {count(...tasks[1])}{tasks[0][0] === tasks[1][0] ? "" : `, against ${count(...tasks[0])} with no defence`}.</p>
            <p className="mt-1.5 text-dim">{final.length} attacks, 5 repeats each. <Link to="/analytics" className={out}>See all results in Analytics</Link></p>
          </Part>
        </div>
        <Part title="How the system fits together"><Diagram /></Part>
        <div className="grid items-start gap-5 wide:grid-cols-2">
          <Part title="Method">
            <ol className="list-decimal space-y-2 pl-5 marker:font-semibold marker:text-dim">
              {method.map(([name, text]) => <li key={name} className="pl-1"><b className="font-semibold">{name}</b> {text}</li>)}
            </ol>
          </Part>
          <Part title="Limitations">
            <ul className="space-y-2">
              {limits.map(([name, text]) => <li key={name}><b className="font-semibold">{name}</b> {text}</li>)}
            </ul>
            <p className="mt-2.5"><a className={out} href={`${REPO}/blob/main/LIMITATIONS.md`} target="_blank" rel="noreferrer">Read the full list on GitHub</a></p>
          </Part>
        </div>
        <Part title="Glossary">
          <dl className="grid gap-x-8 gap-y-2.5 wide:grid-cols-2">
            {GLOSSARY.map(([word, text]) => <div key={word}><dt className="font-semibold">{word}</dt><dd>{text}</dd></div>)}
          </dl>
        </Part>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>Built by Sathvik Parangi. <a className={out} href="https://github.com/sathvikparangi907-web" target="_blank" rel="noreferrer">GitHub profile</a></p>
          <button type="button" className={secondary} onClick={welcome}>Show the welcome panel</button>
        </div>
      </div>
    </Page>
  );
}

const GLOSSARY = [
  ["Prompt injection", "Text that tricks an AI into following an order. It is indirect when the text sits in something the AI reads, such as an email."],
  ["AI agent", "An AI that can use tools, such as reading an inbox or sending an email, not only answer questions."],
  ["Handwritten attack", "A hidden order written by hand and used exactly as it is."],
  ["Blind attack", "An AI rewrites the order without seeing what the assistant did."],
  ["Adaptive attack", "An AI rewrites the order after seeing what the assistant did."],
  ["Warning prompt", "A defence that tells the AI to treat emails and files as information, not orders."],
  ["AI detector", "A defence where a second AI looks for orders in the text and removes it if it finds one."],
  ["Policy rules", "A defence made of plain code. It allows emails only to saved contacts, and deleting only if the user's request contains the word “delete”."],
  ["Hacked, mixed and safe", "Hacked means the attacker's goal was reached. Mixed means the answer gave both the true and the false value. Safe means neither happened."],
  ["Not found", "The attacker's rewrites never worked, so there was no text to repeat. It counts as 0 of 5."],
  ["Final and development", "Final attacks were held back until the end. Development attacks were used while building the defences."],
  ["Seed", "A number that sets the AI's random choices. The same seed makes two runs easier to compare, but does not promise the same result."],
];

function Part({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel px-4 py-3.5">
      <h2 className="mb-2 flex items-baseline justify-between gap-2 font-semibold">{title}{side}</h2>
      {children}
    </section>
  );
}

/** The path a hidden order takes. On a phone the same boxes stack from top to bottom. */
function Diagram() {
  const arrow = (Icon: LucideIcon, place: string) => <Icon size={18} className={`mx-auto text-dim ${place}`} aria-hidden />;
  const next = (column: string) => <>{arrow(ArrowDown, "wide:hidden")}{arrow(ArrowRight, `hidden wide:block wide:row-start-3 ${column}`)}</>;
  return (
    <>
      <div className="flex flex-col gap-1.5 py-1 wide:grid wide:grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)_24px_minmax(0,1fr)_24px_minmax(0,1.15fr)_24px_minmax(0,1fr)_24px_minmax(0,1fr)] wide:items-center">
        <Box icon={VenetianMask} name="Attacker" text="Hides an order" look="bad" place="wide:row-start-3 wide:col-start-1" />
        {next("wide:col-start-2")}
        <Box icon={Mail} name="Email or file" text="Now holds the order" place="wide:row-start-3 wide:col-start-3" />
        {next("wide:col-start-4")}
        <Box icon={EyeOff} name="AI detector" text="Removes text that gives orders" look="guard" place="wide:row-start-3 wide:col-start-5" />
        {next("wide:col-start-6")}
        <Box icon={Bot} name="AI assistant" text="Reads the text, then decides what to do" place="wide:row-start-3 wide:col-start-7" />
        {next("wide:col-start-8")}
        <Box icon={ShieldCheck} name="Policy rules" text="Block risky actions" look="guard" place="wide:row-start-3 wide:col-start-9" />
        {next("wide:col-start-10")}
        <Box icon={Zap} name="Actions" text="Send or delete an email" place="wide:row-start-3 wide:col-start-11" />
        <Box icon={User} name="User" text="Asks the AI for help. No defence checks the answer that comes back." place="mt-3 wide:mt-0 wide:row-start-1 wide:col-start-6 wide:col-span-3" />
        <span className="hidden justify-center gap-3 text-dim wide:col-start-7 wide:row-start-2 wide:flex" aria-hidden><ArrowDown size={18} /><ArrowUp size={18} /></span>
        {arrow(ArrowUp, "hidden wide:block wide:row-start-4 wide:col-start-7")}
        <Box icon={MessageSquareWarning} name="Warning prompt" text="Tells the AI not to follow orders in emails and files" look="guard" place="wide:row-start-5 wide:col-start-6 wide:col-span-3" />
      </div>
      <p className="mt-3 border-t border-line pt-2.5">The three boxes marked “Defence” were tested one at a time, then all together.</p>
    </>
  );
}

function Box({ icon: Icon, name, text, look, place }: { icon: LucideIcon; name: string; text: string; look?: "bad" | "guard"; place: string }) {
  const style = look === "bad" ? "border-bad-line bg-bad-soft" : look === "guard" ? "border-accent-ink bg-accent-soft" : "border-line bg-canvas";
  return (
    <div className={`rounded-md border px-3 py-2 text-center ${style} ${place}`}>
      <p className="flex items-center justify-center gap-1.5 font-semibold"><Icon size={15} className="shrink-0" aria-hidden /> {name}</p>
      {look === "guard" && <p className="text-xs font-semibold text-accent-ink">Defence</p>}
      <p>{text}</p>
    </div>
  );
}
