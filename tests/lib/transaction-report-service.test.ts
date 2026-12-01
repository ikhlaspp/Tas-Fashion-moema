import {beforeEach,it,expect,vi} from 'vitest';
const mock=vi.hoisted(()=>({auth:vi.fn(),range:vi.fn(),gte:vi.fn(),lt:vi.fn()}));
vi.mock('server-only',()=>({}));
vi.mock('@/lib/admin-auth',()=>({requireAdmin:mock.auth}));
vi.mock('@/lib/supabase-admin',()=>({supabaseAdmin:{from:()=>{const q={select:()=>q,gte:mock.gte,lt:mock.lt,order:()=>q,range:mock.range};mock.gte.mockReturnValue(q);mock.lt.mockReturnValue(q);return q;}}}));
import {getMonthlyOrders} from '@/services/transaction-report.service';
beforeEach(()=>vi.resetAllMocks());
it('fetches beyond the database row cap and applies exclusive Jakarta boundaries',async()=>{
 mock.range.mockResolvedValueOnce({data:Array(500).fill({id:'one'})}).mockResolvedValueOnce({data:Array(500).fill({id:'two'})}).mockResolvedValueOnce({data:[{id:'last'}]});
 expect(await getMonthlyOrders('2026-11')).toHaveLength(1001);
 expect(mock.range).toHaveBeenNthCalledWith(3,1000,1499);
 expect(mock.gte).toHaveBeenCalledWith('createdAt','2026-10-31T17:00:00.000Z');
 expect(mock.lt).toHaveBeenCalledWith('createdAt','2026-11-30T17:00:00.000Z');
});
it('does not return partial totals after a query failure',async()=>{mock.range.mockResolvedValueOnce({data:Array(500).fill({id:'one'})}).mockResolvedValueOnce({error:{message:'offline'}});await expect(getMonthlyOrders('2026-11')).rejects.toThrow();});
it('requires admin access before querying',async()=>{mock.auth.mockRejectedValue(new Error('unauthorized'));await expect(getMonthlyOrders('2026-11')).rejects.toThrow('unauthorized');expect(mock.range).not.toHaveBeenCalled();});
