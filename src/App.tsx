import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Toaster } from "sonner";
import { Database } from "@phosphor-icons/react";
import Sidebar, { NAV_ITEMS } from "./components/Sidebar";
import CustomerPortal from "./components/CustomerPortal";
import ErpInvoices from "./components/ErpInvoices";
import SupportDesk from "./components/SupportDesk";
import AutomationMap from "./components/AutomationMap";
import { StoreProvider, useStore } from "./lib/store";
import type { TabKey } from "./types";

function Dashboard() {
  const [tab, setTab] = useState<TabKey>("portal");
  const { openTickets, state } = useStore();
  const reduce = useReducedMotion() ?? false;
  const activeItem = NAV_ITEMS.find((item) => item.key === tab) ?? NAV_ITEMS[0]!;
  const goToPortal = () => setTab("portal");

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#0f1c2e]">
      <Sidebar active={tab} onChange={setTab} openTickets={openTickets} />

      <main className="lg:pl-60">
        <header className="border-b border-[#e2e8f0] bg-white">
          <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-6 sm:px-8">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-[#0e9f6e]">
                Business management console
              </p>
              <h1 className="font-display mt-1.5 text-[27px] font-semibold leading-tight text-[#0f1c2e] sm:text-[34px]">
                BrightPath Training
              </h1>
              <p className="mt-2 max-w-2xl text-[16px] leading-6 text-[#55647a]">
                Enrollments, automated invoicing, AI-classified support and the
                webhook workflow that stitches them together — all in one workspace.
              </p>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <span className="flex items-center gap-2 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-[13px] font-medium text-[#3d4d63]">
                <Database size={16} weight="bold" className="text-[#0e9f6e]" />
                {state.students.length} students · {state.tickets.length} tickets in
                Supabase
              </span>
              <span className="text-[13px] text-[#8a99ad]">
                Viewing: {activeItem.label}
              </span>
            </div>
          </div>
        </header>

        <div className="px-5 py-6 sm:px-8 sm:py-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              initial={reduce ? undefined : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] as const }}
            >
              {tab === "portal" ? <CustomerPortal /> : null}
              {tab === "erp" ? <ErpInvoices onGoToPortal={goToPortal} /> : null}
              {tab === "support" ? <SupportDesk onGoToPortal={goToPortal} /> : null}
              {tab === "automation" ? <AutomationMap /> : null}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className="border-t border-[#e2e8f0] bg-white px-5 py-5 sm:px-8">
          <p className="text-[13px] leading-5 text-[#55647a]">
            BrightPath Training · support tickets, activity and departments are stored in
            your Supabase project; students and invoices stay in this browser&rsquo;s local
            storage.
          </p>
        </footer>
      </main>

      <Toaster richColors position="bottom-right" closeButton />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Dashboard />
    </StoreProvider>
  );
}