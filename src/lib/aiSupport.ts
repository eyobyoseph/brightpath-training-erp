/**
 * Deterministic "AI" support engine.
 *
 * Pure logic, zero network: keyword classification, category → department
 * routing, draft replies and the answer base the chat assistant speaks from.
 * Keeping it pure means the classifier, the store and the chat widget all read
 * the exact same rules.
 */
import type {
  CourseDef,
  Department,
  PaymentMethod,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from "../types";

/* ------------------------------------------------------------------ catalogue */

export const PAYMENT_METHODS: PaymentMethod[] = ["Card", "Bank Transfer", "Cash"];

export const COURSES: CourseDef[] = [
  {
    id: "data-analytics",
    name: "Data Analytics",
    fee: 499,
    seats: 20,
    summary: "SQL, dashboards and reporting fundamentals.",
    duration: "8 weeks",
  },
  {
    id: "ai-automation",
    name: "AI Automation",
    fee: 699,
    seats: 15,
    summary: "Workflow design with Make, Zapier and LLM steps.",
    duration: "10 weeks",
  },
  {
    id: "it-support",
    name: "IT Support Fundamentals",
    fee: 349,
    seats: 25,
    summary: "Helpdesk operations, ticketing and hardware basics.",
    duration: "6 weeks",
  },
  {
    id: "cloud-erp",
    name: "Cloud ERP Basics",
    fee: 549,
    seats: 12,
    summary: "ERP navigation, finance and inventory modules.",
    duration: "6 weeks",
  },
];

export const ESCALATION_LABEL = "Operations Manager (Tier 2)";

/* ---------------------------------------------------------------- classifier */

const BILLING_RE =
  /invoice|payment|paid|refund|bill|charge|price|fee|receipt|card|bank transfer|declin/i;
const TECHNICAL_RE =
  /error|login|log in|password|crash|bug|broken|access|video|stream|portal|browser|reset link|2fa|sign in/i;
const COURSE_RE =
  /course|schedule|syllabus|enrol|enroll|certificate|class|session|seat|timetable|curriculum/i;

const URGENT_RE = /urgent|asap|immediately|failed|failure|error|locked out|double charge/i;
const HIGH_RE = /broken|cannot|can't|unable|blocked|soon|not working|missing|stuck/i;

export interface Classification {
  category: TicketCategory;
  priority: TicketPriority;
}

/** Keyword classifier — the "AI" step of the support workflow. */
export function classifyTicketV2(description: string): Classification {
  const text = description.toLowerCase();

  let category: TicketCategory = "General Inquiry";
  if (BILLING_RE.test(text)) category = "Billing & Invoices";
  else if (TECHNICAL_RE.test(text)) category = "Technical Support";
  else if (COURSE_RE.test(text)) category = "Course & Registration";

  const priority: TicketPriority = URGENT_RE.test(text)
    ? "Urgent"
    : HIGH_RE.test(text)
      ? "High"
      : "Normal";

  return { category, priority };
}

/* ------------------------------------------------------------------- routing */

/**
 * Tokens are matched case-insensitively against the real `departments` rows,
 * so the routing keeps working when a team is renamed in the database.
 */
export const DEPARTMENT_TOKENS: Record<TicketCategory, string[]> = {
  "Billing & Invoices": ["finance", "billing", "payment"],
  "Technical Support": ["it support", "technical"],
  "Course & Registration": ["academic", "admission", "account", "course"],
  "General Inquiry": ["customer care", "general", "inquir"],
};

export const UNASSIGNED_LABEL = "Unassigned · triage queue";

export function routeDepartment(
  category: TicketCategory,
  departments: Department[],
): Department | null {
  for (const token of DEPARTMENT_TOKENS[category]) {
    const match = departments.find((department) =>
      department.name.toLowerCase().includes(token),
    );
    if (match) return match;
  }
  return null;
}

/* -------------------------------------------------------------- draft reply */

export function draftReply(category: TicketCategory, name: string): string {
  const first = name.trim().split(/\s+/)[0] || "there";
  switch (category) {
    case "Billing & Invoices":
      return `Hi ${first}, thanks for flagging this. I have pulled the invoice on your account and I am reviewing the charge now. You will receive a corrected statement within one business day, and nothing further will be charged in the meantime.`;
    case "Course & Registration":
      return `Hi ${first}, happy to help. Your enrolment is confirmed and the full schedule, syllabus and certificate requirements are attached to your student record. The next live session starts at 09:00 and the recording is posted the same afternoon.`;
    case "Technical Support":
      return `Hi ${first}, thanks for reporting this. Our technical team is reproducing the issue on your side of the portal right now. As a first step, please sign out and back in, then confirm whether the error still appears — we will follow up with a fix or a workaround within a few hours.`;
    default:
      return `Hi ${first}, thanks for getting in touch. I have shared your question with the customer care team and they will reply with the details you need. If your issue is about a payment, a login problem or a course date, tell us and we will route it to the right specialist immediately.`;
  }
}

/* --------------------------------------------------------- legacy normalisers */

const CATEGORY_MAP: Record<string, TicketCategory> = {
  billing: "Billing & Invoices",
  "billing & invoices": "Billing & Invoices",
  "billing & payments": "Billing & Invoices",
  technical: "Technical Support",
  "technical support": "Technical Support",
  "course info": "Course & Registration",
  "course & registration": "Course & Registration",
  "general inquiry": "General Inquiry",
  "general inquiries": "General Inquiry",
};

export function normalizeCategory(value: string | null | undefined): TicketCategory {
  return CATEGORY_MAP[(value ?? "").trim().toLowerCase()] ?? "General Inquiry";
}

export function normalizePriority(value: string | null | undefined): TicketPriority {
  const next = (value ?? "").trim().toLowerCase();
  if (next === "urgent") return "Urgent";
  if (next === "high") return "High";
  return "Normal";
}

export function normalizeStatus(value: string | null | undefined): TicketStatus {
  const next = (value ?? "").trim().toLowerCase();
  if (next === "in progress") return "In Progress";
  if (next === "resolved" || next === "closed") return "Resolved";
  if (next === "escalated") return "Escalated";
  return "Open";
}

/* ------------------------------------------------------------------ chat brain */

export interface ChatAnswer {
  answer: string;
  topic: string;
}

const FEE_LINE = COURSES.map(
  (course) => `${course.name} — $${course.fee} (${course.duration}, ${course.seats} seats)`,
).join(" · ");

export function answerQuestion(text: string): ChatAnswer {
  const question = text.toLowerCase();

  if (/fee|price|cost|tuition|how much|expensive/.test(question)) {
    return {
      topic: "Course fees",
      answer: `Current fees: ${FEE_LINE}. Every fee includes live classes, recordings, the certificate and one exam retake. You can pay in full or split into two instalments at enrolment.`,
    };
  }

  if (/schedule|class|time|timetable|live|recording|start|when/.test(question)) {
    return {
      topic: "Class schedule",
      answer:
        "Live sessions run every weekday at 09:00 and last 90 minutes. The recording of each session is posted the same afternoon in the Customer Portal. A live Q&A workshop runs Thursdays at 17:00 for every cohort.",
    };
  }

  if (/payment|pay|invoice|refund|card|bank|cash|receipt/.test(question)) {
    return {
      topic: "Payment options",
      answer:
        "We accept Card, Bank Transfer and Cash. Your invoice is issued the moment you enrol and appears in ERP & Invoices as Unpaid until the payment clears. Refunds are available within 14 days of enrolment and before the second live session; approved refunds land in 5–7 business days.",
    };
  }

  if (/login|log in|password|sign in|access|locked|account|2fa/.test(question)) {
    return {
      topic: "Login help",
      answer:
        "To reset your password, choose “Forgot password” on the sign-in screen and open the link we email you within 30 minutes. If the reset link expires or your account is locked after five attempts, reply here and we will unlock it from our side — usually within 20 minutes.",
    };
  }

  if (/course|enrol|enroll|certificate|syllabus|curriculum|learn/.test(question)) {
    return {
      topic: "Courses & enrolment",
      answer: `We run three instructor-led programmes: ${COURSES.map((course) => `${course.name} (${course.duration})`).join(", ")}. Enrolment takes two minutes in the Customer Portal: pick the course, add your details and the invoice is created instantly. You earn a certificate after passing the final assessment.`,
    };
  }

  if (/human|agent|specialist|manager|person|escalat|talk to/.test(question)) {
    return {
      topic: "Human handoff",
      answer:
        "I can hand this to a specialist right away. Use “Convert chat to ticket” below — I will attach this transcript, classify it, and route it to the team that owns it, with an urgent flag if it needs Tier 2.",
    };
  }

  return {
    topic: "Getting started",
    answer:
      "I can help with courses, schedules, payments or login issues — or convert this chat into a ticket for a human specialist. Try one of the quick questions below.",
  };
}