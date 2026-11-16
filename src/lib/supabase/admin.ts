import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cached: SupabaseClient | null = null;

/**
 * Đo hiệu năng: PERF_DB_LATENCY_MS giả lập độ trễ mạng tới Supabase thật (vd 40ms);
 * PERF_LOG=1 in số lượt gọi DB. Mặc định tắt — không ảnh hưởng production.
 */
const env = (k: string) => (globalThis as any).process?.env?.[k] as string | undefined;
export const perf = { calls: 0 };
const perfFetch: typeof fetch = async (input, init) => {
  const lat = Number(env("PERF_DB_LATENCY_MS") || 0), log = env("PERF_LOG") === "1";
  perf.calls++;
  if (log) console.log(`[db] ${String(input instanceof Request ? input.url : input).replace(/^https?:\/\/[^/]+/, "").slice(0, 110)}`);
  if (lat) await new Promise((r) => setTimeout(r, lat));
  return fetch(input, init);
};

/** Client service-role: bỏ qua RLS. CHỈ dùng trong server sau khi đã kiểm tra quyền. */
export function admin(): SupabaseClient {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY");
  cached = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: env("PERF_DB_LATENCY_MS") || env("PERF_LOG") ? { fetch: perfFetch } : undefined });
  return cached;
}
