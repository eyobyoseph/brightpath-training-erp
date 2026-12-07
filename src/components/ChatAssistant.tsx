import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowClockwise,
  ChatCircleDots,
  Lifebuoy,
  PaperPlaneTilt,
  Robot,
  Sparkle,
} from "@phosphor-icons/react";
import { answerQuestion } from "../lib/aiSupport";
import { useStore } from "../lib/store";

interface ChatMessage {
  id: string;
  role: "student" | "assistant";
  text: string;
  topic?: string;
}

const QUICK_PROMPTS = ["Course fees", "Class schedule", "Payment options", "Login help"];

const GREETING =
  "Hi, I am the BrightPath support assistant. Ask me about course fees, class schedules, payments or a login problem — I answer instantly and can turn this chat into a routed ticket.";

const fieldClass =
  "mt-1 w-full rounded-lg border border-[#dbe3ed] bg-white px-3 py-2 text-[15px] text-[#0f1c2e] outline-none transition focus:border-[#0e9f6e] focus:ring-2 focus:ring-[#0e9f6e]/25";

export default function ChatAssistant() {
  const { submitTicket } = useStore();
  const reduce = useReducedMotion() ?? false;
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: "greeting", role: "assistant", text: GREETING, topic: "Welcome" },
  ]);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [ticketCode, setTicketCode] = useState<string | null>(null);
  const [ticketSummary, setTicketSummary] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  const scroller = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => timers.current.forEach((id) => window.clearTimeout(id));
  }, []);

  useEffect(() => {
    const node = scroller.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, typing]);

  const send = (raw?: string) => {
    const text = (raw ?? draft).trim();
    if (!text) return;
    setDraft("");
    setMessages((prev) => [
      ...prev,
      { id: `s-${Date.now()}`, role: "student", text },
    ]);
    setTyping(true);
    const timer = window.setTimeout(() => {
      const reply = answerQuestion(text);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: reply.answer,
          topic: reply.topic,
        },
      ]);
      setTyping(false);
    }, 520);
    timers.current.push(timer);
  };

  const transcript = () =>
    messages
      .filter((message) => message.id !== "greeting")
      .map((message) => `${message.role === "student" ? "Student" : "Assistant"}: ${message.text}`)
      .join("\n")
      .slice(0, 1200);

  const convertToTicket = async () => {
    if (messages.length < 2) {
      toast.error("Ask a question first — the transcript becomes the ticket description.");
      return;
    }
    if (!name.trim() || !email.trim()) {
      toast.error("Add your name and email so the specialist can reply.");
      return;
    }
    setBusy(true);
    const result = await submitTicket({
      name: name.trim(),
      email: email.trim(),
      description: `Chat transcript\n${transcript()}`,
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    const code = /TCK-\d+/.exec(result.message)?.[0] ?? "Ticket created";
    setTicketCode(code);
    setTicketSummary(result.message);
    toast.success("Chat converted into a classified support ticket");
  };

  const restart = () => {
    setMessages([{ id: "greeting", role: "assistant", text: GREETING, topic: "Welcome" }]);
    setTicketCode(null);
    setTicketSummary(null);
    setDraft("");
  };

  return (
    <section
      className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,28,46,0.04)] sm:p-6"
      aria-labelledby="chat-assistant-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef2f7] text-[#2563eb]">
            <Robot size={20} weight="bold" />
          </span>
          <div>
            <p className="font-mono text-[13px] uppercase tracking-[0.1em] text-[#8a99ad]">
              00 · Instant answers
            </p>
            <h3
              id="chat-assistant-title"
              className="font-display text-[19px] font-semibold text-[#0f1c2e]"
            >
              BrightPath AI Support Assistant
            </h3>
          </div>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-[#e7f7f0] px-2.5 py-1 text-[13px] font-semibold text-[#0b7f58]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#0e9f6e]" aria-hidden />
          Replies instantly
        </span>
      </div>

      <div
        ref={scroller}
        className="mt-4 max-h-[320px] space-y-3 overflow-y-auto rounded-xl bg-[#f8fafc] p-3.5"
        aria-live="polite"
        aria-atomic="false"
      >
        <AnimatePresence initial={false}>
          {messages.map((message) => (
            <motion.div
              key={message.id}
              layout={!reduce}
              initial={reduce ? false : { y: 10 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] as const }}
              className={`flex ${message.role === "student" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-6 ${
                  message.role === "student"
                    ? "rounded-br-md bg-[#0e9f6e] text-white"
                    : "rounded-bl-md border border-[#e2e8f0] bg-white text-[#3d4d63]"
                }`}
              >
                {message.role === "assistant" && message.topic ? (
                  <p className="mb-1 flex items-center gap-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[#8a99ad]">
                    <Sparkle size={13} weight="fill" className="text-[#2563eb]" />
                    {message.topic}
                  </p>
                ) : null}
                {message.text}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {typing ? (
          <div className="flex justify-start">
            <div className="flex items-center gap-1 rounded-2xl rounded-bl-md border border-[#e2e8f0] bg-white px-3.5 py-3">
              {[0, 1, 2].map((dot) => (
                <motion.span
                  key={dot}
                  className="h-1.5 w-1.5 rounded-full bg-[#8a99ad]"
                  animate={reduce ? undefined : { y: [0, -3, 0] }}
                  transition={{ duration: 0.8, repeat: Infinity, delay: dot * 0.12 }}
                />
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => send(prompt)}
            className="rounded-full border border-[#e2e8f0] bg-white px-3 py-1.5 text-[14px] font-medium text-[#3d4d63] transition-colors hover:border-[#0e9f6e]/45 hover:text-[#0b7f58]"
          >
            {prompt}
          </button>
        ))}
      </div>

      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor="chat-input">
            Ask the support assistant a question
          </label>
          <input
            id="chat-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="When does the next Data Analytics cohort start?"
            autoComplete="off"
            className="w-full rounded-lg border border-[#dbe3ed] bg-white px-3 py-2.5 text-[15px] text-[#0f1c2e] outline-none transition focus:border-[#0e9f6e] focus:ring-2 focus:ring-[#0e9f6e]/25"
          />
        </div>
        <button
          type="submit"
          className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg bg-[#0f1c2e] text-white transition-colors hover:bg-[#182c47]"
          aria-label="Send question"
        >
          <PaperPlaneTilt size={18} weight="bold" />
        </button>
      </form>

      <div className="mt-4 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5">
        <p className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-[#55647a]">
          <Lifebuoy size={15} className="text-[#2563eb]" />
          Convert chat to support ticket
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div>
            <label
              className="block text-[13px] font-semibold text-[#55647a]"
              htmlFor="chat-name"
            >
              Your name
            </label>
            <input
              id="chat-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Daniel Mercer"
              autoComplete="name"
              className={fieldClass}
            />
          </div>
          <div>
            <label
              className="block text-[13px] font-semibold text-[#55647a]"
              htmlFor="chat-email"
            >
              Email
            </label>
            <input
              id="chat-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="daniel@northgate.io"
              autoComplete="email"
              className={fieldClass}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => void convertToTicket()}
          disabled={busy}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0e9f6e] px-4 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#0b8a5f] disabled:cursor-not-allowed disabled:opacity-70"
        >
          <ChatCircleDots size={18} weight="bold" />
          {busy ? "Creating ticket…" : "Convert chat to support ticket"}
        </button>

        <AnimatePresence>
          {ticketCode ? (
            <motion.div
              initial={reduce ? undefined : { y: 8 }}
              animate={{ y: 0 }}
              exit={reduce ? undefined : { y: -6, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] as const }}
              className="mt-3 rounded-lg border border-[#0e9f6e]/35 bg-[#e7f7f0] px-3.5 py-3"
            >
              <p className="text-[15px] font-semibold text-[#0b5d41]">{ticketCode}</p>
              {ticketSummary ? (
                <p className="mt-1 text-[14px] leading-5 text-[#146b4f]">{ticketSummary}</p>
              ) : null}
              <p className="mt-1 text-[14px] leading-5 text-[#146b4f]">
                The transcript is attached and the ticket is already in the AI Support Desk with a
                drafted reply.
              </p>
              <button
                type="button"
                onClick={restart}
                className="mt-2 flex items-center gap-1.5 text-[14px] font-semibold text-[#0b7f58] underline-offset-2 hover:underline"
              >
                <ArrowClockwise size={15} />
                Start a new chat
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </section>
  );
}