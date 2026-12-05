// Dates are handled as local 'YYYY-MM-DD' strings. (toISOString() would shift the day in India.)
const p = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
export const today = () => iso(new Date());
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const monthStart = (s: string) => s.slice(0, 8) + '01';
export const addMonths = (s: string, n: number) => { const d = parse(monthStart(s)); d.setMonth(d.getMonth() + n); return iso(d); };
export const monthName = (s: string) => parse(s).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export const dayName = (s: string) => parse(s).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
export const inr = (n: number | string) =>
  '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const qty = (n: number | string, unit: string) => `${Number(n)} ${unit}`;

export function upiLink(upiId: string, payee: string, amount: number, note: string): string {
  const e = (s: string) => encodeURIComponent(s);
  return `upi://pay?pa=${e(upiId).replace('%40', '@')}&pn=${e(payee)}&am=${Number(amount).toFixed(2)}&cu=INR&tn=${e(note)}`;
}
