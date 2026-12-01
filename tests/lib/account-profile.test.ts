import {beforeEach,it,expect,vi} from 'vitest';
const mocks=vi.hoisted(()=>({auth:vi.fn(),signOut:vi.fn(),compare:vi.fn(),single:vi.fn(),update:vi.fn(),eq:vi.fn(),limit:vi.fn()}));
vi.mock('@/auth',()=>({auth:mocks.auth,signOut:mocks.signOut}));
vi.mock('bcryptjs',()=>({compare:mocks.compare}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
vi.mock('@/lib/rate-limit',()=>({rateLimit:mocks.limit,getClientIp:async()=> '127.0.0.1'}));
vi.mock('@/lib/supabase-admin',()=>({supabaseAdmin:{from:()=>({select:()=>({eq:()=>({single:mocks.single})}),update:mocks.update})}}));
import {updateAdminProfile} from '@/lib/account-actions';
function form(){const f=new FormData();f.set('name','Admin Toko');f.set('email','admin@example.com');f.set('currentPassword','password-long');f.set('id','another-admin');return f;}
beforeEach(()=>{vi.resetAllMocks();mocks.auth.mockResolvedValue({user:{id:'current-admin'}});mocks.limit.mockResolvedValue({ok:true});mocks.single.mockResolvedValue({data:{email:'admin@example.com',passwordHash:'hash'}});mocks.compare.mockResolvedValue(true);mocks.eq.mockResolvedValue({error:null});mocks.update.mockReturnValue({eq:mocks.eq});});
it('rejects anonymous updates',async()=>{mocks.auth.mockResolvedValue(null);expect((await updateAdminProfile(undefined,form())).success).toBe(false);expect(mocks.single).not.toHaveBeenCalled();});
it('rejects incorrect current password without writing',async()=>{mocks.compare.mockResolvedValue(false);expect((await updateAdminProfile(undefined,form())).success).toBe(false);expect(mocks.update).not.toHaveBeenCalled();});
it('updates only the authenticated user, ignoring submitted id',async()=>{expect((await updateAdminProfile(undefined,form())).success).toBe(true);expect(mocks.eq).toHaveBeenCalledWith('id','current-admin');expect(mocks.signOut).not.toHaveBeenCalled();});
it('reports duplicate email without signing out',async()=>{mocks.eq.mockResolvedValue({error:{code:'23505'}});expect((await updateAdminProfile(undefined,form())).error).toContain('Email sudah digunakan');expect(mocks.signOut).not.toHaveBeenCalled();});
it('requires a new login after changing email',async()=>{const f=form();f.set('email','new@example.com');await updateAdminProfile(undefined,f);expect(mocks.signOut).toHaveBeenCalledWith({redirectTo:'/admin/login?updated=1'});});
it('blocks rate limited attempts before database access',async()=>{mocks.limit.mockResolvedValue({ok:false,retryAfterSec:60});expect((await updateAdminProfile(undefined,form())).success).toBe(false);expect(mocks.single).not.toHaveBeenCalled();});
