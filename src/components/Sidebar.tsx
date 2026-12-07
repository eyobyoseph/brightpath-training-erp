import { useState } from "react";
import type { ComponentType } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  GitBranch,
  Headset,
  List,
  Path,
  Receipt,
  Users,
  X,
} from "@phosphor-icons/react";
import type { TabKey } from "../types";
import { BRAND_NAME, BRAND_TAGLINE } from "../lib/store";

type IconComponent = ComponentType<{
  size?: number | string;
  weight?: "thin" | "light" | "regular" | "bold" | "fill" | "duotone";
  className?: string;
}>;

export interface NavItem {
  key: TabKey;
  label: string;
  hint: string;
  icon: IconComponent;
}

export const NAV_ITEMS: NavItem[] = [
  {
    key: "portal",
    label: "Customer Portal",
    hint: "Registration & ticket forms",
    icon: Users,
  },
  {
    key: "erp",
    label: "ERP & Invoices",
    hint: "Revenue, billing, seats",
    icon: Receipt,
  },
  {
    key: "support",
    label: "AI Support Desk",
    hint: "Classified ticket queue",
    icon: Headset,
  },
  {
    key: "automation",
    label: "Live Automation Map",
    hint: "Workflow, webhook, log",
    icon: GitBranch,
  },
];

interface SidebarProps {
  active: TabKey;
  onChange: (key: TabKey) => void;
  openTickets: number;
}

function BrandMark() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#0e9f6e] text-white shadow-sm">
        <Path size={20} weight="bold" />
      </span>
      <span className="leading-tight">
        <span className="font-display block text-[15px] font-semibold text-[#0f1c2e]">
          BrightPath
        </span>
        <span className="block text-[13px] text-[#55647a]">Training ops</span>
      </span>
    </div>
  );
}

export default function Sidebar({ active, onChange, openTickets }: SidebarProps) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();

  const handleSelect = (key: TabKey) => {
    onChange(key);
    setOpen(false);
  };

  const navList = (
    <nav className="flex flex-col gap-1" aria-label="Dashboard sections">
      {NAV_ITEMS.map((item) => {
        const isActive = item.key === active;
        const Icon = item.icon;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => handleSelect(item.key)}
            aria-current={isActive ? "page" : undefined}
            className={`relative flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-150 ${
              isActive
                ? "bg-[#e7f7f0] text-[#0b7f58]"
                : "text-[#3d4d63] hover:bg-[#f1f5f9] hover:text-[#0f1c2e]"
            }`}
          >
            <span
              aria-hidden
              className={`absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-[#0e9f6e] transition-opacity ${
                isActive ? "opacity-100" : "opacity-0"
              }`}
            />
            <Icon
              size={20}
              weight={isActive ? "fill" : "regular"}
              className="mt-0.5 shrink-0"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold leading-5">
                {item.label}
              </span>
              <span className="mt-0.5 block text-[13px] leading-4 text-[#55647a]">
                {item.hint}
              </span>
            </span>
            {item.key === "support" && openTickets > 0 ? (
              <span className="tnum mt-0.5 rounded-full bg-[#dc2626] px-1.5 py-0.5 text-[13px] font-semibold leading-4 text-white">
                {openTickets}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      <div className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-[#e2e8f0] bg-white/95 px-5 py-3 backdrop-blur lg:hidden">
        <BrandMark />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#e2e8f0] text-[#0f1c2e] transition-colors hover:bg-[#f1f5f9]"
          aria-label="Open navigation"
          aria-expanded={open}
        >
          <List size={22} />
        </button>
      </div>

      <AnimatePresence>
        {open ? (
          <motion.div
            className="fixed inset-0 z-50 lg:hidden"
            initial={reduce ? undefined : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setOpen(false)}
              className="absolute inset-0 h-full w-full bg-[#0f1c2e]/40"
            />
            <motion.div
              initial={reduce ? undefined : { x: -28 }}
              animate={{ x: 0 }}
              exit={reduce ? undefined : { x: -28 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] as const }}
              className="absolute inset-y-0 left-0 flex w-[82%] max-w-[300px] flex-col gap-6 overflow-y-auto border-r border-[#e2e8f0] bg-white px-5 py-5"
            >
              <div className="flex items-start justify-between">
                <BrandMark />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#55647a] transition-colors hover:bg-[#f1f5f9]"
                  aria-label="Close navigation"
                >
                  <X size={20} />
                </button>
              </div>
              {navList}
              <p className="mt-auto text-[13px] leading-5 text-[#55647a]">
                {BRAND_TAGLINE}. Records stay in this browser.
              </p>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-6 border-r border-[#e2e8f0] bg-white px-4 py-6 lg:flex">
        <div className="px-2">
          <BrandMark />
        </div>
        {navList}
        <div className="mt-auto rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-3">
          <p className="text-[13px] font-semibold text-[#0f1c2e]">
             Cloud-connected workspace
           </p>
           <p className="mt-1 text-[13px] leading-5 text-[#55647a]">
             {BRAND_NAME} saves support tickets and activity to Supabase and posts
             each event to your automation webhook.
           </p>
        </div>
      </aside>
    </>
  );
}