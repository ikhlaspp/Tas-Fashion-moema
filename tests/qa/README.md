# Disposable CI backend

The qa job starts a real Supabase stack on its own GitHub runner. It needs no
hosted Supabase keys or production admin account. Never link tests/qa to a hosted
project. The test-only baseline fills in tables predating migrations 001–006; the
application migrations themselves run unchanged in one transaction.

prepare-qa.ts checks both exact loopback API/database addresses before any SQL or
HTTP request. It seeds four catalog models and a random bcrypt admin credential,
checks anonymous catalog access and denial of sensitive tables/stock RPC, and masks
all ephemeral credentials before exporting them for build and browser tests.

Unit tests run before the local HTTP environment is exported, preserving their
HTTPS image-validation fixtures. All existing smoke files and browser projects are
retained, including mobile WebKit. The whole smoke suite is guarded again before
execution because guest checkout and paid-order tests mutate stock/order state.
The local stack is always removed afterward. Never point this suite at production.

No application auth, validation, RLS policy or hosted schema is relaxed by this
harness. The production upgrade is an application/runtime release; it does not run
schema migrations or seed commands against a hosted database.
