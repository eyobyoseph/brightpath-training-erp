import { useState } from "react";
import type { ComponentType } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowsClockwise,
  CurrencyDollar,
  Gauge,
  Student,
  WebhooksLogo,
} from "@phosphor-icons/react";
import { computeKpis } from "../../lib/monitoring";
import { formatClock, formatCurrency, useStore } from "../../lib/store";

type KpiIcon = ComponentType<{
  size?: number;
  weight?: "regular" | "bold" | "fill";
  className?: string;
}>;

interface KpiCard {
  key: string;
  label: string;
  value: string;
  caption: string;
  icon: KpiIcon;
}

const CARD =
  "rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,28,46,0.04)]";

export default function OpsKpiBar() {
  const { state, supportLoading, lastSyncAt, refreshAll } = useStore();
  const [refreshing, setRefreshing] = useState(false);
  const reduce = useReducedMotion() ?? false;

  const kpis = computeKpis(state);
  const paidInvoices = state.invoices.filter((invoice) => invoice.status === "Paid").length;
  const webhookConfigured = state.webhookUrl.trim().length > 0;

  const cards: KpiCard[] = [
    {
      key: "enrollments",
      label: "Total active enrollments",
      value: kpis.activeEnrollments.toLocaleString("en-US"),
      caption: `Across ${state.erpCourses.length || 4} live course tracks`,
      icon: Student,
    },
    {
      key: "sla",
      label: "Ticket resolution & SLA rate",
      value: kpis.slaRate === null ? "—" : `${kpis.slaRate}%`,
      caption:
        kpis.ticketsTotal === 0
          ? "No tickets in the queue yet"
          : `${kpis.ticketsResolved} of ${kpis.ticketsTotal} tickets resolved`,
      icon: Gauge,
    },
    {
      key: "revenue",
      label: "Total recognized revenue",
      value: formatCurrency(kpis.revenue),
      caption: `${paidInvoices} paid invoice${paidInvoices === 1 ? "" : "s"} in the ledger`,
      icon: CurrencyDollar,
    },
    {
      key: "webhooks",
      label: "Webhook events dispatched",
      value: kpis.webhookDispatched.toLocaleString("en-US"),
      caption: "Successful catch-hook deliveries this session",
      icon: WebhooksLogo,
    },
  ];

  const handleRefresh = async () => {
    setRefreshing(true);
    const { error } = await refreshAll();
    setRefreshing(false);
    if (error) toast.error(error);
    else toast.success("Live metrics refreshed");
  };

  const supabaseLabel = supportLoading ? "Syncing…" : "Connected";
  const supabaseTone = supportLoading
    ? "bg-[#fffbeb] text-[#b45309] ring-[#fde68a]"
    : "bg-[#f4fdf9] text-[#0b7f58] ring-[#d6f2e6]";
  const dotTone = supportLoading ? "bg-[#d97706]" : "bg-[#0e9f6e]";

  return (
    <section aria-label="Live operations KPIs" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card, index) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.key}
              className={CARD}
              initial={reduce ? false : { y: 10 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.35, delay: index * 0.05, ease: "easeOut" }}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-[13px] font-semibold uppercase leading-5 tracking-[0.08em] text-[#55647a]">
                  {card.label}
                </p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f4fdf9] text-[#0b7f58] ring-1 ring-[#d6f2e6]">
                  <Icon size={16} weight="bold" />
                </span>
              </div>
              <p className="tnum mt-3 text-[26px] font-semibold leading-8 text-[#0f1c2e]">
                {card.value}
              </p>
              <p className="mt-1 text-[13px] leading-5 text-[#55647a]">{card.caption}</p>
            </motion.div>
          );
        })}
      </div>

      <div className={CARD}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-semibold ring-1 ${supabaseTone}`}
          >
            <span className="relative flex h-2 w-2 items-center justify-center">
              <span className={`h-2 w-2 rounded-full ${dotTone}`} />
              {!reduce && !supportLoading ? (
                <motion.span
                  aria-hidden
                  className="absolute h-2 w-2 rounded-full bg-[#0e9f6e]"
                  animate={{ scale: [1, 2.4], opacity: [0.6, 0] }}
                  transition={{ duration: 1.9, repeat: Infinity, ease: "easeOut" }}
                />
              ) : null}
            </span>
            Supabase Cloud · {supabaseLabel}
          </span>

          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-semibold ring-1 ${
              webhookConfigured
                ? "bg-[#f4fdf9] text-[#0b7f58] ring-[#d6f2e6]"
                : "bg-[#f8fafc] text-[#55647a] ring-[#e2e8f0]"
            }`}
          >
            <WebhooksLogo size={14} weight="bold" />
            Zapier Webhook · {webhookConfigured ? "Active" : "Not configured"}
          </span>

          <span className="text-[13px] leading-5 text-[#55647a]">
            Last refresh{" "}
            <span className="tnum font-mono text-[#3d4d63]">
              {lastSyncAt ? formatClock(lastSyncAt) : "—"}
            </span>
          </span>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="ml-auto inline-flex items-center gap-2 rounded-lg bg-[#0e9f6e] px-3.5 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#0b8a5f] disabled:cursor-wait disabled:opacity-60"
          >
            <ArrowsClockwise
              size={16}
              weight="bold"
              className={refreshing && !reduce ? "animate-spin" : undefined}
            />
            {refreshing ? "Refreshing…" : "Refresh live metrics"}
          </button>
        </div>
        <p className="mt-3 text-[13px] leading-5 text-[#8a99ad]">
          Ticket metrics are derived from stored ticket timestamps and outcomes.
        </p>
      </div>
    </section>
  );
}