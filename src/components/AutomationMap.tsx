import { Fragment, useState } from "react";
import type { FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
  CheckCircle,
  Database,
  EnvelopeSimple,
  Info,
  Lightning,
  Robot,
  WebhooksLogo,
  XCircle,
} from "@phosphor-icons/react";
import type { ComponentType } from "react";
import type { FlowNodeKey, LogLevel } from "../types";
import { formatClock, useStore } from "../lib/store";
import OpsKpiBar from "./automation/OpsKpiBar";
import AlertsCenter from "./automation/AlertsCenter";
import TeamPerformance from "./automation/TeamPerformance";

type NodeIcon = ComponentType<{
  size?: number;
  weight?: "regular" | "bold" | "fill";
  className?: string;
}>;

interface FlowNode {
  key: FlowNodeKey;
  title: string;
  caption: string;
  icon: NodeIcon;
}

const NODES: FlowNode[] = [
  {
    key: "trigger",
    title: "App trigger",
    caption: "Registration or ticket form submits",
    icon: Lightning,
  },
  {
    key: "database",
    title: "Database",
    caption: "Visual label — records persist in this browser",
    icon: Database,
  },
  {
    key: "webhook",
    title: "Make / Zapier",
    caption: "Fire-and-forget POST to your Zapier/Make catch-hook",
    icon: WebhooksLogo,
  },
  {
    key: "classifier",
    title: "AI classifier",
    caption: "Keyword rules tag category and priority",
    icon: Robot,
  },
  {
    key: "delivery",
    title: "Gmail & ERP",
    caption: "Reply dispatch plus invoice ledger update",
    icon: EnvelopeSimple,
  },
];

const LEVEL_STYLES: Record<LogLevel, { text: string; icon: NodeIcon }> = {
  success: { text: "text-[#0b7f58]", icon: CheckCircle },
  error: { text: "text-[#b91c1c]", icon: XCircle },
  info: { text: "text-[#1d4ed8]", icon: Info },
};

export default function AutomationMap() {
  const { state, lastEvent, setWebhookUrl, testConnection } = useStore();
  const reduce = useReducedMotion() ?? false;
  const [url, setUrl] = useState(state.webhookUrl);
  const [testing, setTesting] = useState(false);

  const recentSteps = state.activity.slice(0, 4).map((event) => event.step);

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setWebhookUrl(url.trim());
    toast.success(
      url.trim() ? "Webhook URL saved" : "Webhook URL cleared — events will log as skipped",
    );
  };

  const handleTest = async () => {
    setTesting(true);
    const result = await testConnection();
    setTesting(false);
    if (result.ok) toast.success(result.message);
    else toast.error(result.message);
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#0e9f6e]">
          Tab 4 · Automation
        </p>
        <h2 className="font-display mt-1 text-[22px] font-semibold text-[#0f1c2e] sm:text-[26px]">
          Reporting &amp; monitoring command center
        </h2>
        <p className="mt-1.5 max-w-2xl text-[16px] leading-6 text-[#55647a]">
          Live KPIs, alert rules and team performance read straight from Supabase, then the
          automation flow below shows each step firing on every form submission.
        </p>
      </div>

      <OpsKpiBar />

      <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,28,46,0.04)]">
        <div className="flex flex-col gap-2 md:flex-row md:items-stretch">
          {NODES.map((node, index) => {
            const Icon = node.icon;
            const isLive = lastEvent?.step === node.key;
            const isRecent = recentSteps.includes(node.key);
            return (
              <Fragment key={node.key}>
                <motion.div
                  layout
                  className={`relative min-w-0 flex-1 rounded-xl border px-3.5 py-3 transition-colors ${
                    isRecent
                      ? "border-[#0e9f6e]/45 bg-[#f4fdf9]"
                      : "border-[#e2e8f0] bg-[#f8fafc]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        isRecent
                          ? "bg-[#0e9f6e] text-white"
                          : "bg-white text-[#55647a] ring-1 ring-[#e2e8f0]"
                      }`}
                    >
                      <Icon size={16} weight="bold" />
                    </span>
                    <p className="text-[14px] font-semibold leading-5 text-[#0f1c2e]">
                      {node.title}
                    </p>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-5 text-[#55647a]">
                    {node.caption}
                  </p>
                  {isLive && !reduce ? (
                    <motion.span
                      key={lastEvent!.id}
                      aria-hidden
                      className="pointer-events-none absolute inset-0 rounded-xl ring-2 ring-[#0e9f6e]"
                      initial={{ opacity: 0.85, scale: 1 }}
                      animate={{ opacity: 0, scale: 1.08 }}
                      transition={{ duration: 1.4, ease: "easeOut" }}
                    />
                  ) : null}
                  {isLive ? (
                    <span className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold text-[#0b7f58]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0e9f6e]" />
                      Latest event
                    </span>
                  ) : null}
                </motion.div>
                {index < NODES.length - 1 ? (
                  <div
                    aria-hidden
                    className="flex shrink-0 items-center justify-center md:w-5"
                  >
                    <span className="h-4 w-px bg-[#cbd5e1] md:h-px md:w-full" />
                  </div>
                ) : null}
              </Fragment>
            );
          })}
        </div>
      </section>

      <AlertsCenter />

      <TeamPerformance />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,28,46,0.04)]">
          <h3 className="font-display text-[17px] font-semibold text-[#0f1c2e]">
            Webhook settings
          </h3>
          <p className="mt-1 text-[14px] leading-5 text-[#55647a]">
            Paste a Make.com or Zapier catch-hook URL. Every registration, ticket and
            status change posts a JSON payload to it.
          </p>
          <form className="mt-4 space-y-3" onSubmit={handleSave}>
            <div>
              <label
                htmlFor="webhook-url"
                className="block text-[13px] font-semibold uppercase tracking-[0.08em] text-[#55647a]"
              >
                Webhook URL
              </label>
              <input
                id="webhook-url"
                name="webhookUrl"
                type="url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://hook.make.com/xxxxxxxxxxxx"
                className="mt-1.5 w-full rounded-lg border border-[#dbe3ed] bg-white px-3 py-2.5 font-mono text-[14px] text-[#0f1c2e] outline-none transition focus:border-[#0e9f6e] focus:ring-2 focus:ring-[#0e9f6e]/25"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="rounded-lg bg-[#0e9f6e] px-3.5 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#0b8a5f]"
              >
                Save URL
              </button>
              <button
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="rounded-lg border border-[#0f1c2e] px-3.5 py-2.5 text-[14px] font-semibold text-[#0f1c2e] transition-colors hover:bg-[#eef2f7] disabled:cursor-wait disabled:opacity-60"
              >
                {testing ? "Testing…" : "Test connection"}
              </button>
            </div>
          </form>
          <p className="mt-3 rounded-lg bg-[#f8fafc] px-3 py-2.5 text-[13px] leading-5 text-[#55647a]">
            Requests are fire-and-forget: the record saves locally even when the
            endpoint rejects the call, and the outcome is written to the activity log.
          </p>
        </section>

        <section className="rounded-2xl border border-[#e2e8f0] bg-white shadow-[0_1px_2px_rgba(15,28,46,0.04)]">
          <div className="flex items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 py-4">
            <h3 className="font-display text-[17px] font-semibold text-[#0f1c2e]">
              Activity log
            </h3>
            <span className="tnum rounded-full bg-[#eef2f7] px-2.5 py-0.5 text-[13px] font-semibold text-[#3d4d63]">
              {state.activity.length} events
            </span>
          </div>

          {state.activity.length === 0 ? (
            <p className="px-5 py-10 text-center text-[15px] leading-6 text-[#55647a]">
              No events yet. Enroll a student or submit a ticket and each automation
              step lands here with a timestamp.
            </p>
          ) : (
            <ul className="log-scroll max-h-[420px] divide-y divide-[#eef2f7] overflow-y-auto">
              {state.activity.map((event) => {
                const style = LEVEL_STYLES[event.level];
                const EventIcon = style.icon;
                return (
                  <li
                    key={event.id}
                    className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-[#f8fafc]"
                  >
                    <EventIcon
                      size={16}
                      weight="fill"
                      className={`mt-0.5 shrink-0 ${style.text}`}
                    />
                    <p className="min-w-0 flex-1 text-[14px] leading-6 text-[#3d4d63]">
                      {event.message}
                    </p>
                    <span className="shrink-0 font-mono text-[13px] text-[#8a99ad]">
                      {formatClock(event.at)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <p className="text-[13px] leading-5 text-[#8a99ad]">
        Metrics read live from Supabase; webhook dispatches are fire-and-forget.
      </p>
    </div>
  );
}