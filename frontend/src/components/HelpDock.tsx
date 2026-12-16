import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Phone, PhoneCall, Send, ShieldAlert, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiGet, apiStream, errorMessage } from "@/lib/api";
import type { ChatIn, ChatMessage } from "@/lib/types";
import { cn } from "@/lib/utils";

export const EMERGENCY_NUMBERS = [
  { id: "112", label: "National emergency", hint: "Police, fire, ambulance - one number", number: "112", primary: true },
  { id: "police", label: "Police", hint: "Crime, threat, road accident", number: "100" },
  { id: "fire", label: "Fire", hint: "Fire, gas leak, rescue", number: "101" },
  { id: "ambulance", label: "Ambulance", hint: "Medical emergency", number: "108" },
  { id: "women", label: "Women helpline", hint: "Harassment, safety", number: "1091" },
  { id: "child", label: "Child helpline", hint: "Child in distress", number: "1098" },
  { id: "cyber", label: "Cyber crime", hint: "Online fraud, scams", number: "1930" },
  { id: "disaster", label: "Disaster management", hint: "Flood, building collapse", number: "1078" },
  { id: "electricity", label: "Electricity emergency", hint: "Live wire, sparking pole", number: "1912" },
];

const SUGGESTIONS = [
  "How do I report a pothole?",
  "What happens after I file a complaint?",
  "Which department handles streetlights?",
  "There is a live wire sparking on my street",
];

function sessionId(): string {
  const k = "civictrack-chat-session";
  let id = localStorage.getItem(k);
  if (!id) {
    id = crypto.randomUUID().replace(/-/g, "");
    localStorage.setItem(k, id);
  }
  return id;
}

/** Tiny formatter: **bold** and "- " bullets; everything else is plain text. */
function Formatted({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => {
        const bullet = /^\s*[-*•]\s+/.test(line);
        const parts = line.replace(/^\s*[-*•]\s+/, "").split(/\*\*(.+?)\*\*/g);
        const body = parts.map((p, j) => (j % 2 ? <b key={j}>{p}</b> : p.replace(/^#+\s*/, "")));
        if (!line.trim()) return <div key={i} className="h-2" />;
        return bullet ? <div key={i} className="flex gap-2 pl-1"><span aria-hidden>•</span><span>{body}</span></div> : <p key={i}>{body}</p>;
      })}
    </>
  );
}

export function EmergencyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="emergency-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-heading text-navy"><ShieldAlert className="size-5 text-red-600" />Emergency numbers</DialogTitle>
          <DialogDescription>If someone is in danger, call now. CivicTrack complaints are not monitored in real time.</DialogDescription>
        </DialogHeader>
        <ul className="grid gap-2">
          {EMERGENCY_NUMBERS.map((e) => (
            <li key={e.id}>
              <a
                href={`tel:${e.number}`}
                data-testid={`emergency-call-${e.id}`}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-[background-color,border-color,transform] duration-150 hover:-translate-y-px",
                  e.primary ? "border-red-300 bg-red-600 text-white hover:bg-red-700" : "border-slate-200 bg-white hover:border-red-300 hover:bg-red-50",
                )}
              >
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", e.primary ? "bg-white/20" : "bg-red-100 text-red-700")}><PhoneCall className="size-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{e.label}</span>
                  <span className={cn("block text-xs", e.primary ? "text-red-100" : "text-slate-500")}>{e.hint}</span>
                </span>
                <span className="font-mono text-lg font-bold tabular-nums">{e.number}</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="text-xs text-slate-500">National helplines for India, free to call. For non-urgent civic issues, file a complaint instead.</p>
      </DialogContent>
    </Dialog>
  );
}

function ChatPanel({ onClose }: { onClose: () => void }) {
  const sid = useRef(sessionId()).current;
  const qc = useQueryClient();
  const hist = useQuery({ queryKey: ["chat", sid], queryFn: () => apiGet<ChatMessage[]>(`/chat/${sid}`), staleTime: Infinity });
  const [pending, setPending] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const messages = [...(hist.data ?? []), ...pending];

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, pending]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;
    setInput("");
    setBusy(true);
    setPending([{ id: "u", role: "user", content: message }, { id: "a", role: "assistant", content: "" }]);
    const body: ChatIn = { session_id: sid, message };
    try {
      await apiStream("/chat", body, (d) => setPending((p) => [p[0], { ...p[1], content: p[1].content + d }]));
    } catch (e) {
      setPending((p) => [p[0], { ...p[1], content: errorMessage(e, "Sorry, I couldn't answer just now. For emergencies call 112.") }]);
    }
    await qc.invalidateQueries({ queryKey: ["chat", sid] });
    setPending([]);
    setBusy(false);
  };

  return (
    <section
      data-testid="chat-panel"
      aria-label="CivicTrack help assistant"
      className="fixed right-3 bottom-24 z-50 flex h-[min(600px,calc(100svh-8rem))] w-[calc(100vw-1.5rem)] max-w-sm animate-[dock-in_200ms_ease-out] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:right-6"
    >
      <header className="flex items-center gap-3 bg-navy-deep px-4 py-3 text-white">
        <span className="grid size-9 place-items-center rounded-full bg-sky-civic"><Bot className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-sm font-semibold">Help Assistant</p>
          <p className="text-[11px] text-sky-300">AI · answers may be imperfect · demo data</p>
        </div>
        <button type="button" onClick={onClose} data-testid="chat-close-button" aria-label="Close assistant" className="grid size-8 place-items-center rounded-full hover:bg-white/10"><X className="size-4" /></button>
      </header>

      <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4" data-testid="chat-messages">
        <div className="rounded-xl bg-white p-3 text-sm text-slate-700 ring-1 ring-slate-200">
          Hi! I can help you report an issue, track a complaint (share its code like <b>CT-2026-ABC123</b>), find the right department or explain projects and budgets.
          <p className="mt-2 text-xs font-semibold text-red-700">In an emergency, call 112.</p>
        </div>
        {messages.map((m, i) => (
          <div key={m.id + i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div
              data-testid={m.role === "user" ? "chat-message-user" : "chat-message-assistant"}
              className={cn("max-w-[85%] space-y-1 rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed", m.role === "user" ? "rounded-br-sm bg-navy text-white" : "rounded-bl-sm bg-white text-slate-800 ring-1 ring-slate-200")}
            >
              {m.content ? <Formatted text={m.content} /> : <span className="inline-flex gap-1" aria-label="Assistant is typing"><Dot d={0} /><Dot d={150} /><Dot d={300} /></span>}
            </div>
          </div>
        ))}
        {messages.length === 0 && !hist.isLoading && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s, i) => (
              <button key={s} type="button" data-testid={`chat-suggestion-${i}`} onClick={() => send(s)} className="rounded-full bg-white px-3 py-1.5 text-left text-xs font-medium text-navy ring-1 ring-slate-200 transition-colors hover:bg-sky-50 hover:ring-sky-300">{s}</button>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2 border-t border-slate-200 bg-white p-3">
        <input
          data-testid="chat-input"
          value={input}
          maxLength={1500}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask anything about civic services…"
          className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 focus:outline-none"
        />
        <button type="submit" data-testid="chat-send-button" disabled={busy || !input.trim()} aria-label="Send message" className="grid size-10 place-items-center rounded-lg bg-sky-civic text-white transition-colors hover:bg-sky-700 disabled:opacity-50"><Send className="size-4" /></button>
      </form>
    </section>
  );
}

const Dot = ({ d }: { d: number }) => <span className="size-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${d}ms` }} />;

/** Floating, app-wide help: emergency numbers + AI assistant. Mounted once in App.tsx. */
export default function HelpDock() {
  const [chat, setChat] = useState(false);
  const [sos, setSos] = useState(false);
  return (
    <>
      {chat && <ChatPanel onClose={() => setChat(false)} />}
      <div className="fixed right-3 bottom-4 z-50 flex items-center gap-2 sm:right-6 sm:bottom-6">
        <button
          type="button"
          data-testid="emergency-button"
          onClick={() => setSos(true)}
          className="flex h-12 items-center gap-2 rounded-full bg-red-600 px-4 text-sm font-bold text-white shadow-lg shadow-red-900/20 transition-[background-color,transform] duration-150 hover:-translate-y-0.5 hover:bg-red-700 focus-visible:ring-4 focus-visible:ring-red-300 focus-visible:outline-none"
        >
          <Phone className="size-4" />SOS 112
        </button>
        <button
          type="button"
          data-testid="chat-toggle-button"
          aria-label={chat ? "Close help assistant" : "Open help assistant"}
          onClick={() => setChat((c) => !c)}
          className="grid size-14 place-items-center rounded-full bg-navy text-white shadow-xl shadow-slate-900/25 transition-[background-color,transform] duration-150 hover:-translate-y-0.5 hover:bg-navy-deep focus-visible:ring-4 focus-visible:ring-sky-300 focus-visible:outline-none"
        >
          {chat ? <X className="size-6" /> : <Bot className="size-6" />}
        </button>
      </div>
      <EmergencyDialog open={sos} onOpenChange={setSos} />
    </>
  );
}
