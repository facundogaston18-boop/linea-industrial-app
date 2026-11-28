import { createClient } from "@supabase/supabase-js";

// La URL y la clave publicable de Supabase son públicas por diseño:
// la seguridad la dan las reglas (RLS) de la base, no esconder estas claves.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? "";
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";

export const supabaseConfigurado = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const supabase = createClient(SUPABASE_URL || "http://localhost", SUPABASE_KEY || "sin-clave", {
  auth: { persistSession: true, autoRefreshToken: true, flowType: "pkce", detectSessionInUrl: true },
});
