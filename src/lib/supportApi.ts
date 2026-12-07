/**
 * Every Supabase read/write for the support slice of the console.
 * Functions never throw: they return `{ data, error }` so callers can toast the
 * message and refresh state.
 */
import { supabase } from "../integrations/supabase/client";
import { parseAlertRules, serializeAlertRules } from "./monitoring";
import type { AlertRules } from "./monitoring";
import type {
  ActivityEvent,
  Department,
  FlowNodeKey,
  LogLevel,
  Ticket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from "../types";
import {
  UNASSIGNED_LABEL,
  ESCALATION_LABEL,
  draftReply,
  normalizeCategory,
  normalizePriority,
  normalizeStatus,
  routeDepartment,
} from "./aiSupport";

export interface Result<T> {
  data: T | null;
  error: string | null;
}

interface DepartmentRow {
  id: string;
  name: string | null;
  lead_email: string | null;
  slack_channel: string | null;
}

interface TicketRow {
  id: string;
  ticket_code: string | null;
  customer_name: string | null;
  customer_email: string | null;
  issue_description: string | null;
  title: string | null;
  category: string | null;
  priority: string | null;
  status: string | null;
  department_id: string | null;
  created_at: string | null;
  departments: { name: string | null } | null;
}

interface ActivityRow {
  id: string;
  kind: string | null;
  ticket_code: string | null;
  customer_name: string | null;
  message: string | null;
  created_at: string | null;
}

export interface NewTicketInput {
  name: string;
  email: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  departmentId: string | null;
}

/* ------------------------------------------------------------------ helpers */

function toIso(value: string | null | undefined): string {
  if (!value) return new Date().toISOString();
  const normalized = value.replace(" ", "T").replace(/(\.\d{3})\d+/, "$1");
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function normalizeDepartment(row: DepartmentRow): Department {
  return {
    id: row.id,
    name: row.name?.trim() || "Support team",
    leadEmail: row.lead_email,
    slackChannel: row.slack_channel,
  };
}

export function normalizeTicketRow(row: TicketRow, departments: Department[]): Ticket {
  const category = normalizeCategory(row.category);
  const status = normalizeStatus(row.status);
  const embedded = row.departments?.name?.trim() || null;
  const matched = embedded
    ? departments.find((department) => department.name === embedded) ?? null
    : departments.find((department) => department.id === row.department_id) ??
      routeDepartment(category, departments);

  const department =
    status === "Escalated" ? ESCALATION_LABEL : embedded ?? matched?.name ?? UNASSIGNED_LABEL;

  const name = row.customer_name?.trim() || "Unnamed student";
  const description = row.issue_description?.trim() || row.title?.trim() || "No description provided.";

  return {
    id: row.id,
    ticketCode: row.ticket_code?.trim() || `TCK-${row.id.slice(0, 4).toUpperCase()}`,
    name,
    email: row.customer_email?.trim() || "no-email@brightpath.training",
    description,
    category,
    priority: normalizePriority(row.priority),
    status,
    department,
    departmentId: row.department_id,
    suggestedReply: draftReply(category, name),
    createdAt: toIso(row.created_at),
  };
}

const ACTIVITY_FLOW: Record<string, { level: LogLevel; step: FlowNodeKey }> = {
  "ticket-created": { level: "info", step: "trigger" },
  "classifier-tagged": { level: "success", step: "classifier" },
  "department-routed": { level: "success", step: "database" },
  escalation: { level: "error", step: "classifier" },
  "manager-alert": { level: "error", step: "classifier" },
  "status-change": { level: "info", step: "database" },
  "customer-confirmation": { level: "success", step: "delivery" },
  "followup-reminder": { level: "info", step: "delivery" },
  "webhook-delivery": { level: "info", step: "webhook" },
};

function normalizeActivity(row: ActivityRow): ActivityEvent {
  const flow = ACTIVITY_FLOW[row.kind ?? ""] ?? { level: "info" as LogLevel, step: "trigger" as FlowNodeKey };
  const prefix = row.ticket_code ? `${row.ticket_code} · ` : "";
  return {
    id: row.id,
    at: toIso(row.created_at),
    message: `${prefix}${row.message?.trim() || "Activity recorded"}`
      .replace(` · ${prefix}`, " · "),
    level: flow.level,
    step: flow.step,
  };
}

/* -------------------------------------------------------------------- reads */

export async function fetchDepartments(): Promise<Result<Department[]>> {
  const { data, error } = await supabase
    .from("departments")
    .select("id, name, lead_email, slack_channel")
    .order("name", { ascending: true });
  if (error) return { data: null, error: error.message };
  return { data: ((data ?? []) as DepartmentRow[]).map(normalizeDepartment), error: null };
}

export async function fetchTickets(): Promise<Result<Ticket[]>> {
  const departmentsResult = await fetchDepartments();
  const departments = departmentsResult.data ?? [];

  const { data, error } = await supabase
    .from("tickets")
    .select("*, departments(name)")
    .order("created_at", { ascending: false });
  if (error) return { data: null, error: error.message };

  const tickets = ((data ?? []) as unknown as TicketRow[]).map((row) =>
    normalizeTicketRow(row, departments),
  );
  return { data: tickets, error: null };
}

export async function fetchActivity(): Promise<Result<ActivityEvent[]>> {
  const { data, error } = await supabase
    .from("activity_events")
    .select("id, kind, ticket_code, customer_name, message, created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return { data: null, error: error.message };
  return { data: ((data ?? []) as ActivityRow[]).map(normalizeActivity), error: null };
}

export async function getWebhookUrl(): Promise<Result<string>> {
  const { data, error } = await supabase
    .from("app_settings")
    .select("key, value")
    .eq("key", "webhook_url")
    .maybeSingle();
  if (error) return { data: null, error: error.message };
  return { data: (data as { value: string | null } | null)?.value ?? "", error: null };
}

interface UserRow {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string | null;
}

/**
 * Resolves the Tier 2 owner written to `tickets.assigned_user_id` on escalation.
 * Returns `data: null` with no error when no matching user exists, so escalation
 * can still complete without an assignee.
 */
export async function fetchOperationsManager(): Promise<
  Result<{ id: string; fullName: string; email: string | null } | null>
> {
  const { data, error } = await supabase
    .from("users")
    .select("id, full_name, email, role");
  if (error) return { data: null, error: error.message };

  const match = ((data ?? []) as UserRow[]).find((row) =>
    /operations|tier\s*2|manager/i.test(`${row.role ?? ""} ${row.full_name ?? ""}`),
  );
  if (!match) return { data: null, error: null };

  return {
    data: {
      id: match.id,
      fullName: match.full_name?.trim() || "Operations Manager",
      email: match.email,
    },
    error: null,
  };
}

export interface SupportSnapshot {
  tickets: Ticket[];
  departments: Department[];
  activity: ActivityEvent[];
  webhookUrl: string;
  error: string | null;
}

/** One round-trip for the whole support slice, used on provider mount. */
export async function fetchSupportSnapshot(): Promise<SupportSnapshot> {
  const [ticketsResult, departmentsResult, activityResult, webhookResult] = await Promise.all([
    fetchTickets(),
    fetchDepartments(),
    fetchActivity(),
    getWebhookUrl(),
  ]);

  return {
    tickets: ticketsResult.data ?? [],
    departments: departmentsResult.data ?? [],
    activity: activityResult.data ?? [],
    webhookUrl: webhookResult.data ?? "",
    error:
      ticketsResult.error ??
      departmentsResult.error ??
      activityResult.error ??
      webhookResult.error ??
      null,
  };
}

/* ------------------------------------------------------------------- writes */

async function nextTicketCode(): Promise<string> {
  const { data } = await supabase.from("tickets").select("ticket_code");
  let highest = 1000;
  ((data ?? []) as { ticket_code: string | null }[]).forEach((row) => {
    const digits = /(\d+)/.exec(row.ticket_code ?? "");
    if (digits) highest = Math.max(highest, Number(digits[1]));
  });
  return `TCK-${highest + 1}`;
}

export async function insertTicket(input: NewTicketInput): Promise<Result<Ticket>> {
  const ticketCode = await nextTicketCode();
  const title = input.description.trim().slice(0, 90);

  const { data, error } = await supabase
    .from("tickets")
    .insert({
      ticket_code: ticketCode,
      customer_name: input.name,
      customer_email: input.email,
      issue_description: input.description,
      title,
      category: input.category,
      priority: input.priority,
      status: "Open",
      department_id: input.departmentId,
    })
    .select("*, departments(name)")
    .single();

  if (error) return { data: null, error: error.message };
  return { data: normalizeTicketRow(data as unknown as TicketRow, []), error: null };
}

export async function updateTicketRow(
  ticketId: string,
  patch: {
    status?: TicketStatus;
    priority?: TicketPriority;
    department_id?: string | null;
    assigned_user_id?: string | null;
  },
): Promise<Result<true>> {
  const { error } = await supabase.from("tickets").update(patch).eq("id", ticketId);
  if (error) return { data: null, error: error.message };
  return { data: true, error: null };
}

export interface NewActivity {
  kind: string;
  ticketCode: string;
  customerName: string;
  message: string;
}

export async function insertActivity(activity: NewActivity): Promise<Result<true>> {
  const { error } = await supabase.from("activity_events").insert({
    kind: activity.kind,
    ticket_code: activity.ticketCode,
    customer_name: activity.customerName,
    message: activity.message,
  });
  if (error) return { data: null, error: error.message };
  return { data: true, error: null };
}

export async function saveWebhookUrl(url: string): Promise<Result<true>> {
  const { error } = await supabase
    .from("app_settings")
    .upsert({ key: "webhook_url", value: url, updated_at: new Date().toISOString() });
  if (error) return { data: null, error: error.message };
  return { data: true, error: null };
}

/**
 * Alert-rule toggles persist as a JSON string in `app_settings` under the
 * `alert_rules` key — the same anon upsert path `webhook_url` already uses, so
 * no schema or policy change is needed. Corrupt values fall back to all-on.
 */
export async function getAlertRules(): Promise<Result<AlertRules>> {
  const { data, error } = await supabase
    .from("app_settings")
    .select("key, value")
    .eq("key", "alert_rules")
    .maybeSingle();
  if (error) return { data: null, error: error.message };
  return {
    data: parseAlertRules((data as { value: string | null } | null)?.value ?? null),
    error: null,
  };
}

export async function saveAlertRules(rules: AlertRules): Promise<Result<true>> {
  const { error } = await supabase.from("app_settings").upsert({
    key: "alert_rules",
    value: serializeAlertRules(rules),
    updated_at: new Date().toISOString(),
  });
  if (error) return { data: null, error: error.message };
  return { data: true, error: null };
}