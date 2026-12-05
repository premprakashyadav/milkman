import { createClient } from '@supabase/supabase-js';
import { environment } from '../../environment';

export const db = createClient(environment.supabaseUrl, environment.supabaseKey);

/** Throw on Supabase errors so callers can use one try/catch. */
export async function q<T = any>(req: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await req;
  if (error) throw new Error(error.message);
  return data as T;
}

/** Supabase returns at most 1000 rows per request; read every page. */
export async function all<T = any>(make: () => any): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = await q<T[]>(make().range(from, from + 999));
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

export interface Item { id: string; name: string; unit: 'L' | 'kg'; price: number; step: number; sort: number; active: boolean; }
export interface Customer { id: string; name: string; mobile: string; address: string; active: boolean; due?: number; }
export interface Delivery { id: number; customer_id: string; item_id: string; day: string; qty: number; rate: number; amount: number; bill_id: string | null; }
export interface Bill {
  id: string; customer_id: string; period: string; total: number; status: 'unpaid' | 'paid';
  paid_on: string | null; paid_mode: string | null; public_token: string;
  customers?: { name: string; mobile: string };
}
export interface Profile { id: string; business_name: string; phone: string; upi_id: string; }
