import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowBendDoubleUpRight,
  ArrowRight,
  Buildings,
  CheckCircle,
  Funnel,
  Headset,
  Robot,
  WarningCircle,
} from "@phosphor-icons/react";
import { TICKET_STATUSES, formatDate, formatClock, useStore } from "../lib/store";
import type { TicketStatus } from "../types";

type Filter = "All" | TicketStatus;

interface SupportDeskProps {
  onGoToPortal: () => void;
}

const statusStyles: Record<TicketStatus, string> = {
  Open: "bg-[#fef4e6] text-[#b45309] border-[#f6d9a8]",
  "In Progress": "bg-[#eaf1fe] text-[#1d4ed8] border-[#c7d8fb]",
  Escalated: "bg-[#fdecec] text-[#b91c1c] border-[#f6c9c9]",
  Resolved: "bg-[#e7f7f0] text-[#0b7f58] border-[#b7e6d3]",
};

export default function SupportDesk({ onGoToPortal }: SupportDeskProps) {
  const { state, updateTicket, escalateTicket, supportLoading } = useStore();
  const reduce = useReducedMotion() ?? false;
  const [filter, setFilter] = useState<Filter>("All");
  const [department, setDepartment] = useState("All Departments");

  const counts: Record<Filter, number> = {
    All: state.tickets.length,
    Open: state.tickets.filter((ticket) => ticket.status === "Open").length,
    "In Progress": state.tickets.filter((ticket) => ticket.status === "In Progress")
      .length,
    Escalated: state.tickets.filter((ticket) => ticket.status === "Escalated").length,
    Resolved: state.tickets.filter((ticket) => ticket.status === "Resolved").length,
  };

  // Departments come from the real `departments` rows, plus any routed label
  // still present on a ticket, so no ticket can hide behind a missing filter.
  const departmentOptions = useMemo(() => {
    const names = state.departments.map((item) => item.name);
    state.tickets.forEach((ticket) => {
      if (!names.includes(ticket.department)) names.push(ticket.department);
    });
    return ["All Departments", ...names];
  }, [state.departments, state.tickets]);

  const visible = state.tickets.filter(
    (ticket) =>
      (filter === "All" || ticket.status === filter) &&
      (department === "All Departments" || ticket.department === department),
  );

  const filters: Filter[] = ["All", ...TICKET_STATUSES];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#0e9f6e]">
            Tab 3 · Support operations
          </p>
          <h2 className="font-display mt-1 text-[22px] font-semibold text-[#0f1c2e] sm:text-[26px]">
            AI support desk
          </h2>
          <p className="mt-1.5 max-w-xl text-[16px] leading-6 text-[#55647a]">
            Every ticket arrives pre-classified with a drafted reply. Edit the draft,
            move the status, close the loop.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-3 py-2">
          <Funnel size={18} className="text-[#2563eb]" />
          <span className="text-[13px] font-medium text-[#3d4d63]">
            {counts.Open} open · {counts["In Progress"]} in progress ·{" "}
            {counts.Escalated} escalated
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter tickets">
        {filters.map((item) => {
          const isActive = filter === item;
          return (
            <button
              key={item}
              type="button"
              onClick={() => setFilter(item)}
              aria-pressed={isActive}
              className={`relative rounded-full px-3.5 py-1.5 text-[14px] font-medium transition-colors ${
                isActive
                  ? "text-white"
                  : "border border-[#e2e8f0] bg-white text-[#3d4d63] hover:border-[#0e9f6e]/40"
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="support-filter-pill"
                  className="absolute inset-0 rounded-full bg-[#0f1c2e]"
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] as const }}
                />
              ) : null}
              <span className="relative">
                {item} ({counts[item]})
              </span>
            </button>
          );
        })}
      </div>

      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Filter by department"
      >
        <span className="flex items-center gap-1.5 pr-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[#8a99ad]">
          <Buildings size={15} />
          Department
        </span>
        {departmentOptions.map((name) => {
          const isActive = department === name;
          return (
            <button
              key={name}
              type="button"
              onClick={() => setDepartment(name)}
              aria-pressed={isActive}
              className={`relative rounded-full px-3.5 py-1.5 text-[14px] font-medium transition-colors ${
                isActive
                  ? "text-white"
                  : "border border-[#e2e8f0] bg-white text-[#3d4d63] hover:border-[#2563eb]/40"
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="support-department-pill"
                  className="absolute inset-0 rounded-full bg-[#2563eb]"
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] as const }}
                />
              ) : null}
              <span className="relative">{name}</span>
            </button>
          );
        })}
      </div>

      {supportLoading && state.tickets.length === 0 ? (
        <div className="space-y-3" aria-busy="true" aria-live="polite">
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="rounded-2xl border border-[#e2e8f0] bg-white p-5"
            >
              <div className="h-3 w-24 animate-pulse rounded bg-[#eef2f7]" />
              <div className="mt-3 h-3 w-2/3 animate-pulse rounded bg-[#eef2f7]" />
              <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-[#eef2f7]" />
            </div>
          ))}
          <p className="text-center text-[14px] text-[#55647a]">
            Loading tickets from the support database…
          </p>
        </div>
      ) : state.tickets.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-[#dbe3ed] bg-white px-5 py-12 sm:items-center sm:text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#eef2f7] text-[#55647a]">
            <Headset size={24} />
          </span>
          <div>
            <p className="text-[16px] font-semibold text-[#0f1c2e]">
              No tickets in the queue
            </p>
            <p className="mt-1 max-w-sm text-[14px] leading-5 text-[#55647a]">
              Submit the support form in the Customer Portal — the classifier tags it
              in the same click.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToPortal}
            className="flex items-center gap-2 rounded-lg bg-[#0e9f6e] px-4 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#0b8a5f]"
          >
            Go to Customer Portal
            <ArrowRight size={16} weight="bold" />
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <AnimatePresence mode="popLayout">
            {visible.map((ticket) => (
              <motion.article
                key={ticket.id}
                layout
                initial={reduce ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] as const }}
                whileHover={reduce ? undefined : { y: -4 }}
                className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,28,46,0.04)] transition-shadow hover:border-[#0e9f6e]/35 hover:shadow-[0_14px_30px_-18px_rgba(15,28,46,0.3)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${
                          ticket.priority === "Urgent"
                            ? "bg-[#fdecec] text-[#b91c1c]"
                            : ticket.priority === "High"
                              ? "bg-[#fef4e6] text-[#b45309]"
                              : "bg-[#eaf1fe] text-[#1d4ed8]"
                        }`}
                      >
                        {ticket.priority === "Normal" ? (
                          <CheckCircle size={14} weight="fill" />
                        ) : (
                          <WarningCircle size={14} weight="fill" />
                        )}
                        {ticket.priority}
                      </span>
                      <span className="flex items-center gap-1 rounded-full bg-[#eef2f7] px-2.5 py-0.5 text-[13px] font-semibold text-[#0f1c2e]">
                        <Robot size={14} weight="fill" />
                        {ticket.category}
                      </span>
                      <span className="flex items-center gap-1 rounded-full bg-[#f1f5f9] px-2.5 py-0.5 text-[13px] font-semibold text-[#3d4d63]">
                        <Buildings size={14} weight="fill" />
                        {ticket.department}
                      </span>
                      <span className="font-mono text-[13px] text-[#8a99ad]">
                        {formatDate(ticket.createdAt)} · {formatClock(ticket.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-[16px] font-semibold text-[#0f1c2e]">
                      <span className="font-mono text-[13px] font-semibold text-[#2563eb]">
                        {ticket.ticketCode}
                      </span>
                      {ticket.name}
                    </p>
                    <p className="text-[13px] text-[#55647a]">{ticket.email}</p>
                  </div>

                  <div>
                    <label
                      htmlFor={`status-${ticket.id}`}
                      className="block text-[13px] font-semibold uppercase tracking-[0.08em] text-[#55647a]"
                    >
                      Status
                    </label>
                    <select
                      id={`status-${ticket.id}`}
                      value={ticket.status}
                      onChange={(event) => {
                        const next = event.target.value as TicketStatus;
                        updateTicket(ticket.id, { status: next });
                        toast.success(`Ticket moved to ${next}`);
                      }}
                      className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-[14px] font-semibold outline-none transition focus:ring-2 focus:ring-[#0e9f6e]/25 ${statusStyles[ticket.status]}`}
                    >
                      {TICKET_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                    {ticket.status !== "Escalated" && ticket.status !== "Resolved" ? (
                      <button
                        type="button"
                        onClick={() => {
                          void escalateTicket(ticket.id).then((result) => {
                            if (result.ok) toast.success(result.message);
                            else toast.error(result.message);
                          });
                        }}
                        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#f6c9c9] bg-[#fdecec] px-3 py-2 text-[13px] font-semibold text-[#b91c1c] transition-colors hover:bg-[#fbdcdc]"
                      >
                        <ArrowBendDoubleUpRight size={15} weight="bold" />
                        Escalate to Tier 2
                      </button>
                    ) : null}
                  </div>
                </div>

                <p className="mt-3 rounded-lg bg-[#f8fafc] px-3.5 py-3 text-[15px] leading-6 text-[#3d4d63]">
                  {ticket.description}
                </p>

                <div className="mt-4">
                  <label
                    htmlFor={`reply-${ticket.id}`}
                    className="block text-[13px] font-semibold uppercase tracking-[0.08em] text-[#55647a]"
                  >
                    Suggested AI reply
                  </label>
                  <textarea
                    id={`reply-${ticket.id}`}
                    key={`${ticket.id}-reply`}
                    defaultValue={ticket.suggestedReply}
                    rows={3}
                    onBlur={(event) => {
                      const value = event.target.value.trim();
                      if (value === ticket.suggestedReply) return;
                      updateTicket(ticket.id, { suggestedReply: value });
                      toast.success("Draft reply saved");
                    }}
                    className="mt-1.5 w-full rounded-lg border border-[#dbe3ed] bg-white px-3 py-2.5 text-[15px] leading-6 text-[#0f1c2e] outline-none transition focus:border-[#0e9f6e] focus:ring-2 focus:ring-[#0e9f6e]/25"
                  />
                  <p className="mt-1 text-[13px] text-[#8a99ad]">
                    Draft edits apply to this session — status, priority and escalation
                    save to the database.
                  </p>
                </div>
              </motion.article>
            ))}
          </AnimatePresence>

          {visible.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#dbe3ed] bg-white px-4 py-6 text-center text-[15px] text-[#55647a]">
              Nothing matches this status and department. Widen the filters to see the
              rest of the queue.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}