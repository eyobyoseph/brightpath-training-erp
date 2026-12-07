import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Briefcase,
  Buildings,
  CheckCircle,
  Handshake,
  Plus,
  Target,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { COURSES, formatCurrency, useStore } from "../../lib/store";
import type { CourseId, Deal, DealStage, DealType } from "../../types";

const STAGES: DealStage[] = ["Lead", "Quote Sent", "Confirmed Sale", "Completed"];

const NEXT_STAGE: Record<DealStage, DealStage | null> = {
  Lead: "Quote Sent",
  "Quote Sent": "Confirmed Sale",
  "Confirmed Sale": "Completed",
  Completed: null,
};

const stageMeta: Record<DealStage, { accent: string; chip: string; blurb: string }> = {
  Lead: {
    accent: "border-t-[#8a99ad]",
    chip: "bg-[#eef2f7] text-[#3d4d63]",
    blurb: "New enquiries not yet quoted",
  },
  "Quote Sent": {
    accent: "border-t-[#1d4ed8]",
    chip: "bg-[#eaf1fe] text-[#1d4ed8]",
    blurb: "Proposal shared, awaiting reply",
  },
  "Confirmed Sale": {
    accent: "border-t-[#0e9f6e]",
    chip: "bg-[#e7f7f0] text-[#0b7f58]",
    blurb: "Roster + invoice generated",
  },
  Completed: {
    accent: "border-t-[#0f1c2e]",
    chip: "bg-[#eef2f7] text-[#0f1c2e]",
    blurb: "Cohort delivered and closed",
  },
};

const fieldClass =
  "mt-1.5 w-full rounded-lg border border-[#dbe3ed] bg-white px-3 py-2.5 text-[16px] text-[#0f1c2e] outline-none transition focus:border-[#0e9f6e] focus:ring-2 focus:ring-[#0e9f6e]/25";
const labelClass =
  "block text-[13px] font-semibold uppercase tracking-[0.08em] text-[#55647a]";

export default function SalesPipeline() {
  const { state, createDeal, advanceDeal } = useStore();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const courseOptions = state.erpCourses.length
    ? state.erpCourses.map((course) => ({
        id: course.id,
        name: course.name,
        fee: course.fee,
      }))
    : COURSES.map((course) => ({ id: course.id, name: course.name, fee: course.fee }));

  const [dealType, setDealType] = useState<DealType>("Corporate");
  const [courseId, setCourseId] = useState<CourseId>(courseOptions[0]!.id);
  const [value, setValue] = useState(String(courseOptions[0]!.fee));

  const grouped = useMemo(() => {
    const map = new Map<DealStage, Deal[]>();
    STAGES.forEach((stage) => map.set(stage, []));
    state.deals.forEach((deal) => {
      const bucket = map.get(deal.stage) ?? [];
      bucket.push(deal);
      map.set(deal.stage, bucket);
    });
    return map;
  }, [state.deals]);

  const pipelineValue = state.deals
    .filter((deal) => deal.stage !== "Completed")
    .reduce((sum, deal) => sum + deal.value, 0);

  const handleCourseChange = (next: CourseId) => {
    setCourseId(next);
    const match = courseOptions.find((course) => course.id === next);
    if (match) setValue(String(match.fee));
  };

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const result = await createDeal({
      customerName: String(data.get("customerName") ?? "").trim(),
      companyName: String(data.get("companyName") ?? "").trim(),
      contactEmail: String(data.get("contactEmail") ?? "").trim(),
      dealType,
      courseId,
      value: Number(value) || 0,
    });
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message);
    form.reset();
    setDealType("Corporate");
    setCourseId(courseOptions[0]!.id);
    setValue(String(courseOptions[0]!.fee));
    setOpen(false);
  };

  const handleAdvance = async (deal: Deal) => {
    const next = NEXT_STAGE[deal.stage];
    if (!next) return;
    setBusy(deal.id);
    const result = await advanceDeal(deal.id, next);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[13px] uppercase tracking-[0.12em] text-[#8a99ad]">
            02 · Sales
          </p>
          <h3 className="font-display mt-1 text-[19px] font-semibold text-[#0f1c2e]">
            Sales pipeline &amp; enrolment updates
          </h3>
          <p className="mt-1 max-w-2xl text-[15px] leading-6 text-[#55647a]">
            Log a corporate or individual sale, then advance the deal. Reaching
            Confirmed Sale adds the student to the roster, raises the VAT invoice and
            deducts a seat and training kit exactly once.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-[#e2e8f0] bg-white px-3 py-2 text-[13px] font-medium text-[#3d4d63]">
            Open pipeline{" "}
            <span className="tnum font-semibold text-[#0f1c2e]">
              {formatCurrency(pipelineValue)}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setOpen((next) => !next)}
            aria-expanded={open}
            className="flex items-center gap-2 rounded-lg bg-[#0e9f6e] px-3.5 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#0b8a5f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e9f6e]"
          >
            <Plus size={18} weight="bold" />
            New deal
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.form
            key="new-deal"
            onSubmit={handleCreate}
            initial={reduce ? undefined : { y: -8 }}
            animate={{ y: 0 }}
            exit={reduce ? undefined : { y: -8, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] as const }}
            className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,28,46,0.04)]"
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className={labelClass} htmlFor="deal-customer">
                  Customer name
                </label>
                <input
                  id="deal-customer"
                  name="customerName"
                  type="text"
                  required
                  placeholder="Adaeze Nwosu"
                  className={fieldClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="deal-company">
                  Company (optional)
                </label>
                <input
                  id="deal-company"
                  name="companyName"
                  type="text"
                  placeholder="Northgate Logistics"
                  className={fieldClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="deal-email">
                  Contact email
                </label>
                <input
                  id="deal-email"
                  name="contactEmail"
                  type="email"
                  required
                  placeholder="adaeze@northgate.io"
                  className={fieldClass}
                />
              </div>
              <div>
                <span className={labelClass}>Deal type</span>
                <div
                  role="group"
                  aria-label="Deal type"
                  className="mt-1.5 grid grid-cols-2 gap-2"
                >
                  {(["Corporate", "Individual"] as DealType[]).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setDealType(option)}
                      aria-pressed={dealType === option}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-[14px] font-semibold transition-colors ${
                        dealType === option
                          ? "border-[#0e9f6e] bg-[#e7f7f0] text-[#0b7f58]"
                          : "border-[#dbe3ed] bg-white text-[#55647a] hover:border-[#c3cedb]"
                      }`}
                    >
                      {option === "Corporate" ? (
                        <Buildings size={16} weight="bold" />
                      ) : (
                        <Target size={16} weight="bold" />
                      )}
                      {option}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelClass} htmlFor="deal-course">
                  Course
                </label>
                <select
                  id="deal-course"
                  value={courseId}
                  onChange={(event) => handleCourseChange(event.target.value as CourseId)}
                  className={fieldClass}
                >
                  {courseOptions.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.name} · {formatCurrency(course.fee)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="deal-value">
                  Deal value
                </label>
                <input
                  id="deal-value"
                  name="value"
                  type="number"
                  min={0}
                  step="1"
                  inputMode="numeric"
                  required
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                  className={fieldClass}
                />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="flex items-center gap-2 rounded-lg bg-[#0f1c2e] px-4 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#182c47] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2e]"
              >
                <Handshake size={18} weight="bold" />
                Log deal in Lead
              </button>
              <p className="text-[13px] leading-5 text-[#55647a]">
                Fires a <span className="font-mono">sales_updated</span> webhook and logs
                the change to the activity feed.
              </p>
            </div>
          </motion.form>
        ) : null}
      </AnimatePresence>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {STAGES.map((stage) => {
          const deals = grouped.get(stage) ?? [];
          const meta = stageMeta[stage];
          return (
            <div
              key={stage}
              className={`rounded-2xl border border-t-[3px] border-[#e2e8f0] bg-white p-4 shadow-[0_1px_2px_rgba(15,28,46,0.04)] ${meta.accent}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-[15px] font-semibold text-[#0f1c2e]">{stage}</h4>
                  <p className="mt-0.5 text-[13px] leading-5 text-[#8a99ad]">{meta.blurb}</p>
                </div>
                <span
                  className={`tnum rounded-full px-2 py-0.5 text-[13px] font-semibold ${meta.chip}`}
                >
                  {deals.length}
                </span>
              </div>

              <div className="mt-3 space-y-3">
                {deals.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#dbe3ed] px-3 py-6 text-center text-[13px] leading-5 text-[#8a99ad]">
                    No deals in this stage
                  </p>
                ) : null}
                <AnimatePresence initial={false}>
                  {deals.map((deal) => (
                    <motion.article
                      key={deal.id}
                      layout
                      initial={reduce ? undefined : { y: 8 }}
                      animate={{ y: 0 }}
                      exit={reduce ? undefined : { y: -8, opacity: 0 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] as const }}
                      className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[15px] font-semibold leading-5 text-[#0f1c2e]">
                          {deal.customerName}
                        </p>
                        <span className="tnum shrink-0 text-[13px] font-semibold text-[#0b7f58]">
                          {formatCurrency(deal.value)}
                        </span>
                      </div>
                      {deal.companyName ? (
                        <p className="mt-1 flex items-center gap-1.5 text-[13px] leading-5 text-[#55647a]">
                          <Briefcase size={14} />
                          {deal.companyName}
                        </p>
                      ) : null}
                      <p className="mt-1 text-[13px] leading-5 text-[#55647a]">
                        {courseOptions.find((course) => course.id === deal.courseId)?.name ??
                          deal.courseId}{" "}
                        · {deal.dealType}
                      </p>
                      {NEXT_STAGE[deal.stage] ? (
                        <button
                          type="button"
                          onClick={() => void handleAdvance(deal)}
                          disabled={busy === deal.id}
                          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#0e9f6e]/40 bg-white px-2.5 py-2 text-[13px] font-semibold text-[#0b7f58] transition-colors hover:bg-[#e7f7f0] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {busy === deal.id ? "Updating…" : `Advance to ${NEXT_STAGE[deal.stage]}`}
                          <ArrowRight size={14} weight="bold" />
                        </button>
                      ) : (
                        <p className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-[#0b7f58]">
                          <CheckCircle size={14} weight="fill" />
                          Closed &amp; delivered
                        </p>
                      )}
                    </motion.article>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}