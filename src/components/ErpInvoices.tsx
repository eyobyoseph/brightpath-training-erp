import CourseInventory from "./erp/CourseInventory";
import FinanceDashboard from "./erp/FinanceDashboard";
import InvoiceManager from "./erp/InvoiceManager";
import SalesPipeline from "./erp/SalesPipeline";
import { useStore } from "../lib/store";

interface ErpInvoicesProps {
  onGoToPortal: () => void;
}

export default function ErpInvoices({ onGoToPortal }: ErpInvoicesProps) {
  const { state, revenue } = useStore();

  const openDeals = state.deals.filter((deal) => deal.stage !== "Completed").length;
  const unpaid = state.invoices.filter((invoice) => invoice.status === "Unpaid").length;

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-[#e2e8f0] bg-white p-5 shadow-[0_1px_2px_rgba(15,28,46,0.04)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[13px] uppercase tracking-[0.14em] text-[#0b7f58]">
              ERP &amp; Invoices
            </p>
            <h2 className="font-display mt-1.5 text-[24px] font-semibold leading-tight text-[#0f1c2e] sm:text-[28px]">
              One operational loop, from first enquiry to cash collected
            </h2>
            <p className="mt-2 max-w-2xl text-[15px] leading-6 text-[#55647a]">
              Deal stages, roster records, itemised VAT invoices and course stock stay
              in step. Every change is written to Supabase, announced over the
              Zapier/Make webhook and recorded on the activity feed.
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5">
              <dt className="text-[13px] text-[#55647a]">Open deals</dt>
              <dd className="tnum font-display mt-0.5 text-[20px] font-semibold text-[#0f1c2e]">
                {openDeals}
              </dd>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5">
              <dt className="text-[13px] text-[#55647a]">Unpaid</dt>
              <dd className="tnum font-display mt-0.5 text-[20px] font-semibold text-[#b45309]">
                {unpaid}
              </dd>
            </div>
            <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5">
              <dt className="text-[13px] text-[#55647a]">Revenue</dt>
              <dd className="tnum font-display mt-0.5 text-[20px] font-semibold text-[#0b7f58]">
                ${Math.round(revenue).toLocaleString("en-US")}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <FinanceDashboard />
      <SalesPipeline />
      <InvoiceManager onGoToPortal={onGoToPortal} />
      <CourseInventory />
    </div>
  );
}