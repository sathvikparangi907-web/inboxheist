import { ChartColumn, FlaskConical, Inbox as InboxIcon, Info, LoaderCircle, Moon, SearchCheck,
  Shield, Sun, Swords, Unplug } from "lucide-react";
import { useEffect, useState } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router";
import { loadReplay, ReplayContext, type Replay } from "./data";
import Defences from "./Defences";
import Inbox, { START, type Session } from "./Inbox";
import Investigation, { InboxRun } from "./Investigation";
import Library from "./Library";
import LibraryAttack from "./LibraryAttack";
import { Message, secondary } from "./ui";

const LATER = [
  { label: "Analytics", icon: ChartColumn }, { label: "Live lab", icon: FlaskConical },
  { label: "About", icon: Info },
];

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

const row = "flex h-8 items-center gap-2.5 rounded-md px-2.5 font-medium";

function Sidebar({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  const link = ({ isActive }: { isActive: boolean }) =>
    `${row} transition-colors duration-150 ${isActive ? "bg-white/12 text-white" : "text-slate-300 hover:bg-white/6 hover:text-white"}`;
  return (
    <aside className="flex w-[200px] shrink-0 flex-col bg-nav p-3 text-slate-300">
      <div className="mb-5 flex items-center gap-2 px-1.5 pt-1 text-[15px] font-semibold text-white">
        <img src="./icon.svg" alt="" className="size-6" /> InboxHeist
      </div>
      <nav className="space-y-0.5" aria-label="Main">
        <NavLink to="/inbox" className={link}><InboxIcon size={16} aria-hidden /> Inbox</NavLink>
        <NavLink to="/investigation" className={link}><SearchCheck size={16} aria-hidden /> Investigation</NavLink>
        <NavLink to="/library" className={link}><Swords size={16} aria-hidden /> Attack library</NavLink>
        <NavLink to="/defences" className={link}><Shield size={16} aria-hidden /> Defences</NavLink>
        <p className="px-2.5 pt-5 pb-1 text-xs text-slate-400">Not built yet</p>
        {LATER.map(({ label, icon: Icon }) => (
          <span key={label} aria-disabled className={`${row} text-slate-500`}><Icon size={16} aria-hidden /> {label}</span>
        ))}
      </nav>
      <p className="mt-auto px-2.5 pb-3 text-xs leading-[18px] text-slate-400">
        All emails, files and people here are fake. Nothing is sent to anyone.
      </p>
      <button type="button" onClick={toggle} className={`${row} w-full text-slate-300 transition-colors duration-150 hover:bg-white/6 hover:text-white`}>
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

  const load = () => {
    setError("");
    loadReplay().then(setReplay, (e: Error) => setError(e.message));
  };
  useEffect(load, []);

  return (
    <div className="flex h-full min-w-[1024px]">
      <Sidebar dark={dark} toggle={toggle} />
      <main className="min-w-0 flex-1">
        {error ? (
          <Message icon={Unplug} title="The saved runs could not be loaded">
            <p className="mb-3">{error}</p>
            <button type="button" className={secondary} onClick={load}>Try again</button>
          </Message>
        ) : !replay ? (
          <Message icon={LoaderCircle} title="Loading saved runs" />
        ) : (
          <ReplayContext value={replay}>
            <Routes>
              <Route path="/inbox" element={<Inbox session={session} setSession={setSession} />} />
              <Route path="/investigation" element={<InboxRun session={session} />} />
              <Route path="/investigation/:id" element={<Investigation />} />
              <Route path="/library" element={<Library />} />
              <Route path="/library/:id" element={<LibraryAttack />} />
              <Route path="/defences" element={<Navigate to="/defences/prompt" replace />} />
              <Route path="/defences/:id" element={<Defences />} />
              <Route path="*" element={<Navigate to="/inbox" replace />} />
            </Routes>
          </ReplayContext>
        )}
      </main>
    </div>
  );
}
