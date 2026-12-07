import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
  Buildings,
  CheckCircle,
  EnvelopeSimple,
  PaperPlaneTilt,
  Robot,
  UserPlus,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import ChatAssistant from "./ChatAssistant";
import {
  COURSES,
  PAYMENT_METHODS,
  formatCurrency,
  useStore,
} from "../lib/store";
import type { CourseId, PaymentMethod } from "../types";

const fieldClass =
  "mt-1.5 w-full rounded-lg border border-[#dbe3ed] bg-white px-3 py-2.5 text-[16px] text-[#0f1c2e] outline-none transition focus:border-[#0e9f6e] focus:ring-2 focus:ring-[#0e9f6e]/25";
const labelClass =
  "block text-[13px] font-semibold uppercase tracking-[0.08em] text-[#55647a]";

export default function CustomerPortal() {
  const { state, remainingSeats, registerStudent, submitTicket, dismissWelcome } =
    useStore();
  const reduce = useReducedMotion();
  const [courseId, setCourseId] = useState<CourseId>(COURSES[0]!.id);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Card");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!state.welcome) return;
    const timer = window.setTimeout(() => dismissWelcome(), 6000);
    return () => window.clearTimeout(timer);
  }, [state.welcome, dismissWelcome]);

  const seatsLeft = remainingSeats[courseId];
  const activeCourse = COURSES.find((course) => course.id === courseId) ?? COURSES[0]!;
  // New tickets are prepended to the store, so the newest row is the submission.
  const latestTicket = submitted ? state.tickets[0] : undefined;

  const handleRegister = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const result = registerStudent({
      name: String(data.get("name") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      courseId,
      method: paymentMethod,
    });
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    form.reset();
    setPaymentMethod("Card");
    toast.success(result.message);
  };

  const handleTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const result = await submitTicket({
      name: String(data.get("name") ?? "").trim(),
      email: String(data.get("email") ?? "").trim(),
      description: String(data.get("description") ?? "").trim(),
    });
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setSubmitted(true);
    form.reset();
    toast.success(result.message);
  };

  const preview = latestTicket
    ? {
        category: latestTicket.category,
        priority: latestTicket.priority,
        department: latestTicket.department,
        ticketCode: latestTicket.ticketCode,
      }
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#0e9f6e]">
            Tab 1 · Customer facing
          </p>
          <h2 className="font-display mt-1 text-[22px] font-semibold text-[#0f1c2e] sm:text-[26px]">
            Customer portal
          </h2>
          <p className="mt-1.5 max-w-xl text-[16px] leading-6 text-[#55647a]">
            An AI assistant answers first, then two forms your customers actually use.
            Every submission is classified, routed and logged automatically.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-[#e2e8f0] bg-white px-3 py-2">
          <EnvelopeSimple size={18} className="text-[#0e9f6e]" />
          <span className="text-[13px] font-medium text-[#3d4d63]">
            {state.students.length} students · {state.tickets.length} tickets
          </span>
        </div>
      </div>

      <AnimatePresence>
        {state.welcome ? (
          <motion.div
            initial={reduce ? undefined : { y: -8 }}
            animate={{ y: 0 }}
            exit={reduce ? undefined : { y: -8, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] as const }}
            role="status"
            className="flex items-start gap-3 rounded-xl border border-[#0e9f6e]/35 bg-[#e7f7f0] px-4 py-3.5"
          >
            <CheckCircle size={22} weight="fill" className="mt-0.5 shrink-0 text-[#0b7f58]" />
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-semibold text-[#0b5d41]">
                Instant welcome email sent
              </p>
              <p className="mt-0.5 text-[14px] leading-5 text-[#146b4f]">
                {state.welcome.name} · {state.welcome.course} · Invoice{" "}
                <span className="font-mono text-[13px]">
                  {state.welcome.invoiceNumber}
                </span>{" "}
                opened as Unpaid in ERP &amp; Invoices. Demo simulation — no email
                leaves this browser.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissWelcome}
              className="shrink-0 rounded-md p-1 text-[#0b5d41] transition-colors hover:bg-[#0e9f6e]/15"
              aria-label="Dismiss welcome confirmation"
            >
              <X size={16} />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <ChatAssistant />

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Course registration */}
        <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,28,46,0.04)] sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e7f7f0] text-[#0b7f58]">
              <UserPlus size={20} weight="bold" />
            </span>
            <div>
              <p className="font-mono text-[13px] uppercase tracking-[0.1em] text-[#8a99ad]">
                01 · Enroll
              </p>
              <h3 className="font-display text-[19px] font-semibold text-[#0f1c2e]">
                Course registration
              </h3>
            </div>
          </div>

          <form className="mt-5 space-y-4" onSubmit={handleRegister}>
            <div>
              <label className={labelClass} htmlFor="reg-name">
                Full name
              </label>
              <input
                id="reg-name"
                name="name"
                type="text"
                required
                autoComplete="name"
                placeholder="Amara Okoye"
                className={fieldClass}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="reg-email">
                  Email
                </label>
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="amara@studio.co"
                  className={fieldClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="reg-phone">
                  Phone
                </label>
                <input
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  placeholder="+1 415 220 8890"
                  className={fieldClass}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="reg-course">
                  Course
                </label>
                <select
                  id="reg-course"
                  name="courseId"
                  value={courseId}
                  onChange={(event) => setCourseId(event.target.value as CourseId)}
                  className={fieldClass}
                >
                  {COURSES.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="reg-method">
                  Payment method
                </label>
                <select
                  id="reg-method"
                  name="method"
                  value={paymentMethod}
                  onChange={(event) =>
                    setPaymentMethod(event.target.value as PaymentMethod)
                  }
                  className={fieldClass}
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2.5">
              <span className="text-[13px] text-[#55647a]">
                {formatCurrency(activeCourse.fee)} per seat · {activeCourse.duration}
              </span>
              <span
                className={`tnum rounded-full px-2 py-0.5 text-[13px] font-semibold ${
                  seatsLeft > 0
                    ? "bg-[#e7f7f0] text-[#0b7f58]"
                    : "bg-[#fdecec] text-[#b91c1c]"
                }`}
              >
                {seatsLeft > 0 ? `${seatsLeft} seats left` : "Course full"}
              </span>
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0e9f6e] px-4 py-3 text-[16px] font-semibold text-white transition-transform duration-150 hover:bg-[#0b8a5f] hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e9f6e]"
            >
              <PaperPlaneTilt size={18} weight="bold" />
              Enroll &amp; generate invoice
            </button>
            <p className="text-[13px] leading-5 text-[#55647a]">
              Creates a student record, an Unpaid invoice and a welcome-email event
              in Supabase, then fires the enrolment webhook.
            </p>
          </form>
        </section>

        {/* Support ticket */}
        <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,28,46,0.04)] sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef2f7] text-[#2563eb]">
              <Robot size={20} weight="bold" />
            </span>
            <div>
              <p className="font-mono text-[13px] uppercase tracking-[0.1em] text-[#8a99ad]">
                02 · Support
              </p>
              <h3 className="font-display text-[19px] font-semibold text-[#0f1c2e]">
                Raise a support ticket
              </h3>
            </div>
          </div>

                    <form className="mt-5 space-y-4" onSubmit={handleTicket}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="ticket-name">
                  Full name
                </label>
                <input
                  id="ticket-name"
                  name="name"
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="Daniel Mercer"
                  className={fieldClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="ticket-email">
                  Email
                </label>
                <input
                  id="ticket-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="daniel@northgate.io"
                  className={fieldClass}
                />
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="ticket-description">
                Issue description
              </label>
              <textarea
                id="ticket-description"
                name="description"
                required
                rows={5}
                placeholder="My invoice charge looks wrong and the payment failed twice."
                className={`${fieldClass} min-h-[120px] resize-y leading-6`}
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#0f1c2e] bg-[#0f1c2e] px-4 py-3 text-[16px] font-semibold text-white transition-transform duration-150 hover:bg-[#182c47] hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2e]"
            >
              <PaperPlaneTilt size={18} weight="bold" />
              Submit &amp; classify
            </button>
          </form>

          <AnimatePresence mode="wait">
            {preview ? (
              <motion.div
                key={latestTicket?.id ?? "preview"}
                initial={reduce ? undefined : { y: 10 }}
                animate={{ y: 0 }}
                exit={reduce ? undefined : { y: 10, opacity: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] as const }}
                className="mt-5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#55647a]">
                    AI classification
                  </span>
                  <span className="font-mono text-[13px] font-semibold text-[#2563eb]">
                    {preview.ticketCode}
                  </span>
                  <span className="rounded-full bg-[#eef2f7] px-2.5 py-0.5 text-[13px] font-semibold text-[#0f1c2e]">
                    {preview.category}
                  </span>
                  <span
                    className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${
                      preview.priority === "Urgent"
                        ? "bg-[#fdecec] text-[#b91c1c]"
                        : "bg-[#eaf1fe] text-[#1d4ed8]"
                    }`}
                  >
                    {preview.priority === "Urgent" ? (
                      <WarningCircle size={14} weight="fill" />
                    ) : (
                      <CheckCircle size={14} weight="fill" />
                    )}
                    {preview.priority}
                  </span>
                  <span className="flex items-center gap-1 rounded-full bg-[#f1f5f9] px-2.5 py-0.5 text-[13px] font-semibold text-[#3d4d63]">
                    <Buildings size={14} weight="fill" />
                    {preview.department}
                  </span>
                </div>
                <p className="mt-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-[#55647a]">
                  Drafted reply
                </p>
                <p className="mt-1 text-[15px] leading-6 text-[#3d4d63]">
                  {latestTicket?.suggestedReply}
                </p>
                <p className="mt-3 text-[13px] leading-5 text-[#55647a]">
                  Saved to the support database and already in the AI Support Desk,
                  where you can edit the draft, change the status or escalate it.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="empty-preview"
                initial={false}
                className="mt-5 rounded-xl border border-dashed border-[#dbe3ed] px-4 py-4"
              >
                <p className="flex items-center gap-2 text-[14px] leading-5 text-[#55647a]">
                  <Robot size={18} className="shrink-0 text-[#8a99ad]" />
                  Submit a ticket and the keyword classifier tags it with a
                  category, a priority and a drafted reply.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>
    </div>
  );
}