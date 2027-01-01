import { ChartColumn, FlaskConical, Inbox as InboxIcon, Info, LoaderCircle, Menu, Moon, SearchCheck,
  Shield, Sun, Swords, Unplug, X } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Navigate, NavLink, Route, Routes, useNavigate } from "react-router";
import { loadReplay, ReplayContext, type Replay } from "./data";
import About from "./About";
import Defences from "./Defences";
import Inbox, { START, type Session } from "./Inbox";
import Investigation, { InboxRun, LiveInvestigation } from "./Investigation";
import { useLiveLab } from "./live";
import LiveLab, { LiveLabOnline } from "./LiveLab";
import Library from "./Library";
import LibraryAttack from "./LibraryAttack";
import MatchingRuns from "./MatchingRuns";
import { Message, secondary } from "./ui";
import Welcome from "./Welcome";

/** The public website: saved runs only. It has no Live lab server, so it never asks for one. */
const ONLINE = import.meta.env.MODE === "online";

// The charts library is large, so it loads only when this screen opens.
const Analytics = lazy(() => import("./Analytics"));

function useDark() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("theme");
    return saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  });
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  const toggle = () => {
    localStorage.setItem("theme", dark ? "light" : "dark");
    setDark(!dark);
  };
  return [dark, toggle] as const;
}

const row = "h-10 items-center gap-2.5 rounded-md px-2.5 font-medium wide:h-8";

function Sidebar({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  // On narrow screens the links and the colour switch sit behind one button.
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const shown = open ? "flex" : "hidden wide:flex";
  const link = ({ isActive }: { isActive: boolean }) =>
    `flex ${row} transition-colors duration-150 ${isActive ? "bg-white/12 text-white" : "text-[oklch(0.87_0.02_263)] hover:bg-white/6 hover:text-white"}`;
  return (
    <aside onKeyDown={(e) => { if (open && e.key === "Escape") { setOpen(false); button.current?.focus(); } }} className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 bg-nav p-3 text-[oklch(0.87_0.02_263)] wide:w-[200px] wide:flex-col wide:flex-nowrap wide:items-stretch wide:gap-0">
      <div className="flex items-center gap-2 px-1.5 text-[15px] wide:mb-5 wide:pt-1 font-semibold text-white">
        <img src="./icon.svg" alt="" className="size-6" /> InboxHeist
      </div>
      <button ref={button} type="button" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}
        className={`flex ${row} ml-auto text-white transition-colors duration-150 hover:bg-white/6 wide:hidden`}>
        {open ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />} Menu
      </button>
      <nav id="menu" className={`${shown} w-full flex-col gap-0.5`} aria-label="Main" onClick={(e) => { if ((e.target as Element).closest("a")) setOpen(false); }}>
        <NavLink to="/inbox" className={link}><InboxIcon size={16} aria-hidden /> Inbox</NavLink>
        <NavLink to="/investigation" className={link}><SearchCheck size={16} aria-hidden /> Investigation</NavLink>
        <NavLink to="/library" className={link}><Swords size={16} aria-hidden /> Attack library</NavLink>
        <NavLink to="/defences" className={link}><Shield size={16} aria-hidden /> Defences</NavLink>
        <NavLink to="/analytics" className={link}><ChartColumn size={16} aria-hidden /> Analytics</NavLink>
        <NavLink to="/live" className={link}><FlaskConical size={16} aria-hidden /> Live lab</NavLink>
        <NavLink to="/about" className={link}><Info size={16} aria-hidden /> About</NavLink>
      </nav>
      <p className="order-last w-full px-1.5 text-xs leading-[18px] text-[oklch(0.87_0.02_263)] wide:order-none wide:mt-auto wide:w-auto wide:px-2.5 wide:pb-3">
        All emails, files and people here are fake. Nothing is sent to anyone.
      </p>
      <button type="button" onClick={toggle} className={`${shown} ${row} w-full text-[oklch(0.87_0.02_263)] transition-colors duration-150 hover:bg-white/6 hover:text-white`}>
        {dark ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />} {dark ? "Light mode" : "Dark mode"}
      </button>
    </aside>
  );
}

export default function App() {
  const [dark, toggle] = useDark();
  const [replay, setReplay] = useState<Replay | null>(null);
  const [error, setError] = useState("");
  const [session, setSession] = useState<Session>(START);
  const [welcome, setWelcome] = useState(() => !localStorage.getItem("welcomed"));
  const go = useNavigate();
  const closeWelcome = () => { localStorage.setItem("welcomed", "yes"); setWelcome(false); };
  const lab = useLiveLab();       // kept here so a run goes on while you look at other screens

  const load = () => {
    setError("");
    loadReplay().then(setReplay, (e: Error) => setError(e.message));
  };
  useEffect(load, []);

  return (
    <div className="flex min-h-svh flex-col wide:h-svh wide:flex-row">
      <Sidebar dark={dark} toggle={toggle} />
      <main className="min-w-0 flex-1 wide:h-full">
        {error ? (
          <Message icon={Unplug} title="The saved runs could not be loaded">
            <p className="mb-3">{error}</p>
            <button type="button" className={secondary} onClick={load}>Try again</button>
          </Message>
        ) : !replay ? (
          <Message icon={LoaderCircle} title="Loading saved runs" />
        ) : (
          <ReplayContext value={replay}>
            <Suspense fallback={<Message icon={LoaderCircle} title="Loading charts" />}><Routes>
              <Route path="/inbox" element={<>
                <Inbox session={session} setSession={setSession} />
                {welcome && <Welcome close={closeWelcome} watch={() => { closeWelcome(); setSession({ ...START, at: 1 }); }}
                  results={() => { closeWelcome(); go("/analytics"); }} />}
              </>} />
              <Route path="/investigation" element={<InboxRun session={session} />} />
              <Route path="/investigation/:id" element={<Investigation />} />
              <Route path="/library" element={<Library />} />
              <Route path="/library/:id" element={<LibraryAttack />} />
              <Route path="/defences" element={<Navigate to="/defences/policy" replace />} />
              <Route path="/defences/:id" element={<Defences />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/runs" element={<MatchingRuns />} />
              {ONLINE ? <Route path="/live/*" element={<LiveLabOnline />} /> : <>
                <Route path="/live" element={<LiveLab lab={lab} />} />
                <Route path="/live/:pair/:defence" element={<LiveInvestigation />} />
              </>}
              <Route path="/about" element={<About welcome={() => { setWelcome(true); go("/inbox"); }} />} />
              <Route path="*" element={<Navigate to="/inbox" replace />} />
            </Routes></Suspense>
          </ReplayContext>
        )}
      </main>
    </div>
  );
}
