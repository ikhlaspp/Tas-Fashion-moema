import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "next-auth";
import type { JWT } from "next-auth/jwt";

type Callbacks = {
  jwt: (args: { token: JWT; user?: { id: string; passwordVersion: string } }) => Promise<JWT>;
  session: (args: { session: Session; token: JWT }) => Promise<Session>;
};
const state = vi.hoisted(() => ({
  callbacks: null as Callbacks | null,
  single: vi.fn(), auth: vi.fn(),
}));
vi.mock("next-auth", () => ({
  default: (config: { callbacks: Callbacks }) => {
    state.callbacks = config.callbacks;
    return { auth: state.auth, signIn: vi.fn(), signOut: vi.fn() };
  },
}));
vi.mock("@/lib/supabase-admin", () => ({
  supabaseAdmin: {
    from: () => ({ select: () => ({ eq: () => ({ single: state.single }) }) }),
  },
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`redirect:${url}`); },
}));
import "@/auth";
import { requireAdmin } from "@/lib/admin-auth";

const secret = "local-unit-test-secret";
const passwordHash = "existing-bcrypt-password-hash";
const version = () => createHmac("sha256", secret).update(passwordHash).digest("hex");
const session = (): Session => ({ user: { id: "admin-id" }, expires: "2099-01-01" });

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", secret);
  state.single.mockReset();
  state.auth.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("admin session password invalidation after Auth.js upgrade", () => {
  it("retains a signed-in admin while the stored password hash is unchanged", async () => {
    const callbacks = state.callbacks!;
    const token = await callbacks.jwt({ token: {}, user: { id: "admin-id", passwordVersion: version() } });
    state.single.mockResolvedValue({ data: { passwordHash }, error: null });
    const checked = await callbacks.jwt({ token });
    expect(checked).toMatchObject({ sub: "admin-id", invalidated: false });
    expect((await callbacks.session({ session: session(), token: checked })).user.id).toBe("admin-id");
  });

  it.each([
    { data: { passwordHash: "changed-password-hash" }, error: null },
    { data: null, error: { code: "PGRST116" } },
  ])("invalidates a password-changed or deleted admin and rejects the server guard", async (lookup) => {
    state.single.mockResolvedValue(lookup);
    const callbacks = state.callbacks!;
    const token = await callbacks.jwt({ token: { sub: "admin-id", passwordVersion: version() } });
    expect(token.invalidated).toBe(true);
    expect(token.sub).toBeUndefined();
    const invalid = await callbacks.session({ session: session(), token });
    expect(invalid.user.id).toBe("");
    state.auth.mockResolvedValue(invalid);
    await expect(requireAdmin()).rejects.toThrow("redirect:/admin/login");
  });

  it("rejects a token with no password version without reading the database", async () => {
    const token = await state.callbacks!.jwt({ token: { sub: "admin-id" } });
    expect(token.invalidated).toBe(true);
    expect(token.sub).toBeUndefined();
    expect(state.single).not.toHaveBeenCalled();
  });
});
