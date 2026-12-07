/**
 * Supabase browser client for the BrightPath Training support console.
 * The anon key is a public client credential; row access is governed by the
 * project's RLS policies (anon read/write on the support tables).
 */
import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL = "https://enxpmcpebcmwraqukvsb.supabase.co";

export const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVueHBtY3BlYmNtd3JhcXVrdnNiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0NjM1MDEsImV4cCI6MjExMjAzOTUwMX0.0YfrC_149mbRgDuQO5hHBPzo6OUFTDlpO-6rG3a2at8";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});