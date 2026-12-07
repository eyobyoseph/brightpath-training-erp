-- Allow 'Escalated' alongside the existing statuses so "Escalate to Tier 2" saves.
ALTER TABLE public.tickets DROP CONSTRAINT IF EXISTS tickets_status_check;
ALTER TABLE public.tickets ADD CONSTRAINT tickets_status_check
  CHECK (status IN ('Open', 'In Progress', 'Escalated', 'Resolved'));

-- Guarded: only rebuild the priority constraint if it exists and excludes 'Urgent'.
DO $$
DECLARE def text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO def
  FROM pg_constraint
  WHERE conname = 'tickets_priority_check'
    AND conrelid = 'public.tickets'::regclass;

  IF def IS NOT NULL AND def NOT LIKE '%Urgent%' THEN
    ALTER TABLE public.tickets DROP CONSTRAINT tickets_priority_check;
    ALTER TABLE public.tickets ADD CONSTRAINT tickets_priority_check
      CHECK (priority IN ('Low', 'Medium', 'High', 'Urgent'));
  END IF;
END $$;