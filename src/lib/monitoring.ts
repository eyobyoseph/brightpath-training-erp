/**
 * Pure view-model derivations for the Reporting & Monitoring command center.
 *
 * Nothing here fetches or mutates: every function maps the current `AppState`
 * (already hydrated from Supabase) into KPI numbers, notification banners and
 * per-team performance rows. Keeping it pure means the dashboard recomputes the
 * moment the store re-hydrates, with zero extra round-trips.
 */
import { ESCALATION_LABEL } from "./aiSupport";
import type { AppState, Ticket } from "../types";

const HOUR_MS = 3_600_000;
const LOW_STOCK_THRESHOLD = 3;

/* --------------------------------------------------------------- alert rules */

export interface AlertRules {
  escalations: boolean;
  lowStock: boolean;
  dailyDigest: boolean;
}

export const DEFAULT_ALERT_RULES: AlertRules = {
  escalations: true,
  lowStock: true,
  dailyDigest: true,
};

const FLAGS: Array<keyof AlertRules> = ["escalations", "lowStock", "dailyDigest"];

/** Defensive parse: missing or corrupt JSON falls back to every rule enabled. */
export function parseAlertRules(raw: string | null | undefined): AlertRules {
  const fallback: AlertRules = { ...DEFAULT_ALERT_RULES };
  if (!raw) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return fallback;
    const record = parsed as Record<string, unknown>;
    FLAGS.forEach((flag) => {
      const next = record[flag];
      if (typeof next === "boolean") fallback[flag] = next;
    });
    return fallback;
  } catch {
    return fallback;
  }
}

export function serializeAlertRules(rules: AlertRules): string {
  return JSON.stringify({
    escalations: rules.escalations,
    lowStock: rules.lowStock,
    dailyDigest: rules.dailyDigest,
  });
}

/* ---------------------------------------------------------------------- KPIs */

export interface Kpis {
  activeEnrollments: number;
  ticketsResolved: number;
  ticketsTotal: number;
  slaRate: number | null;
  revenue: number;
  webhookDispatched: number;
}

export function computeKpis(state: AppState): Kpis {
  const activeEnrollments =
    state.students.length > 0
      ? state.students.length
      : state.erpCourses.reduce((total, course) => total + course.seatsEnrolled, 0);

  const ticketsTotal = state.tickets.length;
  const ticketsResolved = state.tickets.filter((ticket) => ticket.status === "Resolved").length;
  const slaRate = ticketsTotal === 0 ? null : Math.round((ticketsResolved / ticketsTotal) * 100);

  const revenue = state.invoices
    .filter((invoice) => invoice.status === "Paid")
    .reduce((total, invoice) => total + invoice.totalAmount, 0);

  const webhookDispatched = state.activity.filter(
    (event) => event.step === "webhook" && event.level === "success",
  ).length;

  return { activeEnrollments, ticketsResolved, ticketsTotal, slaRate, revenue, webhookDispatched };
}

/* ------------------------------------------------------------- notifications */

export type NotificationSeverity = "error" | "warning" | "success";

export interface NotificationItem {
  id: string;
  at: string;
  severity: NotificationSeverity;
  title: string;
  detail: string;
}

function invoiceStamp(paidAt: string | null, createdAt: string): string {
  return paidAt && paidAt.length > 0 ? paidAt : createdAt;
}

/**
 * Builds the triggered-alerts feed. Newest first, capped at 12 rows, and every
 * row is gated by the matching persisted rule toggle.
 */
export function deriveNotifications(state: AppState, rules: AlertRules): NotificationItem[] {
  const items: NotificationItem[] = [];
  const snapshotAt = state.activity[0]?.at ?? new Date().toISOString();

  if (rules.escalations) {
    const flagged = state.tickets.filter(
      (ticket) => ticket.status === "Escalated" || ticket.priority === "Urgent",
    );
    const seen = new Set<string>();
    flagged.forEach((ticket) => {
      if (seen.has(ticket.id)) return;
      seen.add(ticket.id);
      items.push({
        id: `escalation-${ticket.id}`,
        at: ticket.createdAt,
        severity: "error",
        title: `${ticket.ticketCode} escalated to ${ESCALATION_LABEL}`,
        detail: `${ticket.name} · ${ticket.category} · ${ticket.status} · priority ${ticket.priority}`,
      });
    });
  }

  if (rules.lowStock) {
    state.erpCourses.forEach((course) => {
      const seatsLeft = Math.max(0, course.seatCapacity - course.seatsEnrolled);
      if (seatsLeft >= LOW_STOCK_THRESHOLD && course.kitStock >= LOW_STOCK_THRESHOLD) return;
      items.push({
        id: `stock-${course.id}`,
        at: snapshotAt,
        severity: "warning",
        title: `${course.name} below threshold`,
        detail: `${seatsLeft} of ${course.seatCapacity} seats remaining · ${course.kitStock} kits in stock`,
      });
    });
  }

  if (rules.dailyDigest) {
    state.invoices
      .filter((invoice) => invoice.status === "Paid")
      .forEach((invoice) => {
        items.push({
          id: `paid-${invoice.id}`,
          at: invoiceStamp(invoice.paidAt, invoice.createdAt),
          severity: "success",
          title: `${invoice.number} paid — $${Math.round(invoice.totalAmount).toLocaleString("en-US")} recognized`,
          detail: `${invoice.studentName} · settled in full, ledger updated`,
        });
      });
  }

  return items
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 12);
}

/* --------------------------------------------------------- team performance */

export type TeamStatus = "On Target" | "Needs Attention";

export interface TeamMetric {
  key: string;
  team: string;
  handled: number;
  handledLabel: string;
  avgResponse: string;
  sla: number | null;
  status: TeamStatus;
}

/** Latest activity timestamp that mentions a ticket code, used as resolve time. */
function lastActivityAt(state: AppState, ticketCode: string): string | null {
  let bestTime = Number.NEGATIVE_INFINITY;
  let bestIso: string | null = null;
  state.activity.forEach((event) => {
    if (!event.message.includes(ticketCode)) return;
    const parsed = new Date(event.at).getTime();
    if (Number.isNaN(parsed)) return;
    if (parsed > bestTime) {
      bestTime = parsed;
      bestIso = event.at;
    }
  });
  return bestIso;
}

interface Stats {
  handled: number;
  avgHours: number;
  sla: number | null;
  needsAttention: boolean;
}

function statsFor(state: AppState, tickets: Ticket[], now: number): Stats {
  const handled = tickets.length;
  if (handled === 0) {
    return { handled: 0, avgHours: 0, sla: null, needsAttention: false };
  }

  let totalHours = 0;
  let resolvedCount = 0;
  let urgentOpen = false;

  tickets.forEach((ticket) => {
    const start = new Date(ticket.createdAt).getTime();
    const resolved = ticket.status === "Resolved";
    if (resolved) resolvedCount += 1;
    else if (ticket.priority === "Urgent" || ticket.status === "Escalated") urgentOpen = true;

    const endIso = resolved ? lastActivityAt(state, ticket.ticketCode) : null;
    const end = endIso ? new Date(endIso).getTime() : resolved ? start : now;
    if (!Number.isNaN(start) && !Number.isNaN(end)) {
      totalHours += Math.max(0, (end - start) / HOUR_MS);
    }
  });

  const sla = Math.round((resolvedCount / handled) * 100);
  return { handled, avgHours: totalHours / handled, sla, needsAttention: sla < 80 || urgentOpen };
}

function formatHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "—";
  return `${hours.toFixed(1)}h`;
}

function row(
  key: string,
  team: string,
  stats: Stats,
  handledLabel: string,
): TeamMetric {
  return {
    key,
    team,
    handled: stats.handled,
    handledLabel,
    avgResponse: formatHours(stats.avgHours),
    sla: stats.sla,
    status: stats.needsAttention ? "Needs Attention" : "On Target",
  };
}

/**
 * One row per real `departments` row (so live DB names always render), plus the
 * Tier 2 escalation queue. Finance also counts closed deals.
 */
export function computeTeamMetrics(state: AppState): TeamMetric[] {
  const now = Date.now();
  const departments = state.departments.map((department) => department.name);

  const rows = departments.map((name, index) => {
    const lowered = name.toLowerCase();
    const tickets = state.tickets.filter((ticket) => {
      const owner = ticket.department.toLowerCase();
      return owner === lowered || owner.includes(lowered) || lowered.includes(owner);
    });
    const isFinance = /financ|billing|payment|account/.test(lowered);
    const deals = isFinance ? state.deals.length : 0;
    const stats = statsFor(state, tickets, now);
    const handledLabel = deals
      ? `${tickets.length} ticket${tickets.length === 1 ? "" : "s"} · ${deals} deal${deals === 1 ? "" : "s"}`
      : `${tickets.length} ticket${tickets.length === 1 ? "" : "s"}`;
    return row(`dept-${index}`, name, stats, handledLabel);
  });

  const escalationTickets = state.tickets.filter(
    (ticket) => ticket.department === ESCALATION_LABEL,
  );
  const escalationStats = statsFor(state, escalationTickets, now);
  rows.push(
    row(
      "escalation",
      ESCALATION_LABEL,
      escalationStats,
      `${escalationTickets.length} escalated`,
    ),
  );

  return rows;
}