import { describe, expect, it } from "vitest";
import { assertLocalTargets } from "../qa/local-target";
const api = "http://127.0.0.1:54321";
const db = "postgresql://postgres:local-only@127.0.0.1:54322/postgres";
describe("disposable QA target guard", () => {
  it("accepts only the intended local stack", () => {
    expect(() => assertLocalTargets(api, db)).not.toThrow();
  });
  it.each([
    "https://real.supabase.co", "http://localhost:54321", "http://127.0.0.1:8000",
    "http://127.0.0.1:54321/proxy", "http://user:secret@127.0.0.1:54321",
    "http://127.0.0.1:54321?target=remote", "http://127.0.0.1:54321#remote",
  ])("rejects unsafe API target %s before writes", (target) => {
    expect(() => assertLocalTargets(target, db)).toThrow();
  });
  it.each([
    "postgresql://postgres:secret@db.real.supabase.co:5432/postgres",
    "postgresql://postgres:secret@localhost:54322/postgres",
    "postgresql://postgres:secret@127.0.0.1:5432/postgres",
    "postgresql://postgres:secret@127.0.0.1:54322/production",
    "postgresql://postgres:secret@127.0.0.1:54322/postgres?host=remote",
  ])("rejects unsafe database target %s before writes", (target) => {
    expect(() => assertLocalTargets(api, target)).toThrow();
  });
});
