-- Fix "permission denied for table erp_deals" (and friends) across the ERP + support modules.
-- Strategy: full table/sequence grants to `anon` + `authenticated`, then permissive
-- `FOR ALL USING (true) WITH CHECK (true)` RLS policies on every table the demo app touches.
-- No auth in scope: no auth.uid() predicates anywhere.

-- 1. Schema + blanket privileges (existing objects)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

-- 2. Future objects created in this schema inherit the same privileges
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;

-- 3. Per-table explicit grants + permissive RLS (idempotent, tolerant of missing tables)
DO $$
DECLARE
  t text;
  targets text[] := ARRAY[
    'erp_deals',
    'erp_invoices',
    'erp_students',
    'erp_courses',
    'tickets',
    'activity_events',
    'departments',
    'users',
    'app_settings',
    -- legacy / user-shorthand names: no-ops when absent
    'students',
    'invoices',
    'erp_inventory'
  ];
BEGIN
  FOREACH t IN ARRAY targets LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('GRANT ALL ON TABLE public.%I TO anon, authenticated', t);
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS public_all_%s ON public.%I', t, t);
      EXECUTE format(
        'CREATE POLICY public_all_%s ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)',
        t,
        t
      );
    END IF;
  END LOOP;
END;
$$;