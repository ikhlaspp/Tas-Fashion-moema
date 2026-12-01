import { describe, it, expect } from 'vitest';
import { currentReportMonth, monthWindow, summarizeOrders, reportCsv, type ReportOrder } from '@/lib/transaction-report';
const order = (paymentStatus: ReportOrder['paymentStatus'], total: number): ReportOrder => ({id:'id',customerName:'Ayu',customerEmail:'ayu@example.com',subtotal:total-10,shippingFee:10,total,paymentStatus,createdAt:'2026-10-31T17:00:00Z'});
describe('monthly transaction report',()=>{
 it('uses Jakarta month boundaries including leap years and year rollover',()=>{
  expect(monthWindow('2024-02')).toMatchObject({start:'2024-01-31T17:00:00.000Z',end:'2024-02-29T17:00:00.000Z'});
  expect(monthWindow('2026-12').end).toBe('2026-12-31T17:00:00.000Z');
  expect(currentReportMonth(new Date('2026-10-31T17:00:00Z'))).toBe('2026-11');
 });
 it.each(['2026-00','2026-13','2026-1','1999-12','2200-01','2026-11-01'])('rejects malformed month %s',m=>expect(()=>monthWindow(m)).toThrow());
 it('separates collected income from outstanding orders and excludes failures',()=>{
  expect(summarizeOrders([order('paid',110),order('pending',210),order('failed',310)])).toEqual({turnover:320,income:110,pending:1,paid:1,failed:1,pendingAmount:210});
  expect(summarizeOrders([]).turnover).toBe(0);
 });
 it('exports quoted UTF-8 CSV and neutralizes spreadsheet formulas',()=>{
  const csv=reportCsv('2026-11',[{...order('paid',110),customerName:'=HYPERLINK("bad")',customerEmail:'a,b@example.com'}]);
  expect(csv.startsWith('\uFEFF')).toBe(true);
  expect(csv).toContain('"\'=HYPERLINK(""bad"")"');
  expect(csv).toContain('"a,b@example.com"');
  expect(csv).toContain('"Lunas"');
 });
});
