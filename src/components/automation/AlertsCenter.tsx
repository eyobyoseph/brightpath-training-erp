import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { BellRinging, CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { Switch } from "../ui/switch";
import { deriveNotifications, DEFAULT_ALERT_RULES } from "../../lib/monitoring";
import type { AlertRules, NotificationSeverity } from "../../lib/monitoring";
import { getAlertRules, saveAlertRules } from "../../lib/supportApi";
import { formatClock, useStore } from "../../lib/store";

type BannerIcon = ComponentType<{
  size?: number;
  weight?: "regular" | "bold" | "fill";
  className?: string;
}>;

const SEVERITY: Record<
  NotificationSeverity,
  { border: string; tint: string; iconClass: string; icon: BannerIcon }
> = {
  error: {
    border: "border-l-[#b91c1c]",
    tint: "bg-white",
    iconClass: "text-[#b91c1c]",
    icon: WarningCircle,
  },
  warning: {
    border: "border-l-[#b45309]",
    tint: "bg-white",
    iconClass: "text-[#b45309]",
    icon: WarningCircle,
  },
  success: {
    border: "border-l-[#0b7f58]",
    tint: "bg-white",
    iconClass: "text-[#0b7f58]",
    icon: CheckCircle,
  },
};

const RULE_COPY: Array<{ key: keyof AlertRules; title: string; detail: string }> = [
  {
    key: "escalations",
    title: "High-priority / escalated ticket alert",
    detail: "Fires when a ticket is escalated or tagged Urgent.",
  },
  {
    key: "lowStock",
    title: "Low course seat / kit stock alert",
    detail: "Fires when a course drops below 3 open seats or 3 kits.",
  },
  {
    key: "dailyDigest",
    title: "Daily revenue & operations digest",
    detail: "Rolls up every paid invoice into the digest feed.",
  },
];

const CARD =
  "rounded-2xl border border-[#e2e8f0] bg-white shadow-[0_1px_2px_rgba(15,28,46,0.04)]";

export default function AlertsCenter() {
  const { state, sendSystemAlert } = useStore();
  const [rules, setRules] = useState<AlertRules>(DEFAULT_ALERT_RULES);
  const [loaded, setLoaded] = useState(false);
  const [sending, setSending] = useState(false);
  const reduce = useReducedMotion() ?? false;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await getAlertRules();
      if (cancelled) return;
      if (result.error) toast.error(result.error);
      else if (result.data) setRules(result.data);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const notifications = deriveNotifications(state, rules);
  const activeRules = RULE_COPY.filter((rule) => rules[rule.key]).length;

  const toggleRule = async (key: keyof AlertRules, next: boolean) => {
    const previous = rules;
    const optimistic: AlertRules = { ...rules, [key]: next };
    setRules(optimistic);
    const result = await saveAlertRules(optimistic);
    if (result.error) {
      setRules(previous);
      toast.error(result.error);
    }
  };

  const handleSendTest = async () => {
    setSending(true);
    const result = await sendSystemAlert();
    setSending(false);
    if (result.ok) toast.success(result.message);
    else toast.error(result.message);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <section className={`${CARD} p-5`}>
        <h3 className="font-display text-[17px] font-semibold text-[#0f1c2e]">
          Automated alerts &amp; notification rules
        </h3>
        <p className="mt-1 text-[14px] leading-5 text-[#55647a]">
          Toggles persist to <span className="font-mono text-[13px]">app_settings</span> and
          survive a reload.
        </p>

        <ul className="mt-4 space-y-3">
          {RULE_COPY.map((rule) => (
            <li
              key={rule.key}
              className="flex items-start justify-between gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-3"
            >
              <div className="min-w-0">
                <p className="text-[14px] font-semibold leading-5 text-[#0f1c2e]">
                  {rule.title}
                </p>
                <p className="mt-0.5 text-[13px] leading-5 text-[#55647a]">{rule.detail}</p>
              </div>
              <Switch
                checked={rules[rule.key]}
                onCheckedChange={(next) => void toggleRule(rule.key, next)}
                disabled={!loaded}
                aria-label={rule.title}
                className="mt-1 data-[state=checked]:bg-[#0e9f6e] data-[state=unchecked]:bg-[#cbd5e1]"
              />
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSendTest}
            disabled={sending}
            className="inline-flex items-center gap-2 rounded-lg border border-[#0f1c2e] px-3.5 py-2.5 text-[14px] font-semibold text-[#0f1c2e] transition-colors hover:bg-[#eef2f7] disabled:cursor-wait disabled:opacity-60"
          >
            <BellRinging size={16} weight="bold" />
            {sending ? "Sending…" : "Send test alert to Zapier"}
          </button>
          <span className="text-[13px] leading-5 text-[#8a99ad]">
            {activeRules} of {RULE_COPY.length} rules enabled
          </span>
        </div>
      </section>

      <section className={CARD}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e8f0] px-5 py-4">
          <h3 className="font-display text-[17px] font-semibold text-[#0f1c2e]">
            Triggered notifications feed
          </h3>
          <span className="tnum rounded-full bg-[#eef2f7] px-2.5 py-0.5 text-[13px] font-semibold text-[#3d4d63]">
            {notifications.length} triggered
          </span>
        </div>

        {notifications.length === 0 ? (
          <p className="px-5 py-10 text-center text-[15px] leading-6 text-[#55647a]">
            No alerts triggered — thresholds are clear.
          </p>
        ) : (
          <ul className="max-h-[420px] divide-y divide-[#eef2f7] overflow-y-auto">
            <AnimatePresence initial={false}>
              {notifications.map((item) => {
                const tone = SEVERITY[item.severity];
                const Icon = tone.icon;
                return (
                  <motion.li
                    key={item.id}
                    layout={!reduce}
                    initial={reduce ? false : { opacity: 1, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? undefined : { opacity: 0 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className={`flex items-start gap-3 border-l-4 px-5 py-3.5 ${tone.border} ${tone.tint}`}
                  >
                    <Icon
                      size={16}
                      weight="fill"
                      className={`mt-0.5 shrink-0 ${tone.iconClass}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold leading-5 text-[#0f1c2e]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[13px] leading-5 text-[#55647a]">
                        {item.detail}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[13px] text-[#8a99ad]">
                      {formatClock(item.at)}
                    </span>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}

        <p className="border-t border-[#eef2f7] px-5 py-3 text-[13px] leading-5 text-[#8a99ad]">
          Alerts are derived from stored ticket, course and invoice records — no extra
          database calls.
        </p>
      </section>
    </div>
  );
}