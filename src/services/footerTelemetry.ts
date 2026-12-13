import { supabase } from "../lib/supabase";

/**
 * Records a click on the Ganesh GitHub creator footer link.
 * Asynchronously invokes the Supabase Edge Function without blocking user navigation.
 */
export async function recordFooterClick(): Promise<void> {
  if (!supabase) return;

  try {
    const { error } = await supabase.functions.invoke("record-footer-click", {
      body: {},
    });

    if (error && import.meta.env.DEV) {
      console.warn("[FooterClick] Edge function invoke notice:", error.message);
    }
  } catch (err: unknown) {
    // Fail silently so clicking the link is never delayed or disrupted
    if (import.meta.env.DEV) {
      console.warn("[FooterClick] Recording notice:", err);
    }
  }
}
