// Pre-deploy guard: refuse to ship app code whose database dependencies are
// missing from the target project.
//
// Why this exists. `main` can be merged long before its migrations are applied
// (that is deliberate — see the production migration runbook in docs/). The
// token-gated test flow calls SECURITY DEFINER RPCs introduced in 0025/0026/0032.
// Deploying that code against a database without them means every student hits
// a failure the moment they open a share link: the RPC 404s, startAttempt()
// returns "Could not start the test.", and nobody can sit an exam. Nothing in
// `vercel deploy` notices, because the build succeeds — the breakage is purely
// a runtime schema mismatch.
//
// So: before deploying, probe the target database for each RPC the code needs.
//
// How the probe works. It uses the ANON key only — the same key already shipped
// in the client bundle, so this asks the database nothing a browser couldn't.
// It never writes: `anon` has no EXECUTE grant on these functions, so a call
// against a correctly-migrated database is *rejected*. That rejection is the
// signal we want:
//
//   PGRST202 / HTTP 404  -> PostgREST cannot find the function  -> MISSING
//   42501 permission denied -> the function exists, anon may not call it -> PRESENT
//   anything else         -> the function exists and responded    -> PRESENT
//
// Distinguishing "absent" from "present but forbidden" is the whole trick, and
// it needs no service-role key, no database password, and no write access.
//
// Escape hatch: SKIP_DEPLOY_PREFLIGHT=true. Documented, deliberate, and loud.

import { readFileSync, existsSync } from "node:fs";

// --- env ---------------------------------------------------------------------
// Prefer the real environment; fall back to .env.local so a local
// `npm run deploy` works without exporting anything by hand.
function loadEnvLocal() {
  if (!existsSync(".env.local")) return;
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const [, k, v] = m;
    if (!process.env[k]) process.env[k] = v.replace(/^["']|["']$/g, "");
  }
}
loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (process.env.SKIP_DEPLOY_PREFLIGHT === "true") {
  console.warn(
    "⚠ SKIP_DEPLOY_PREFLIGHT=true — database preflight bypassed. You are on your own.",
  );
  process.exit(0);
}

if (!url || !anon) {
  console.error(
    "✗ NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY not set.\n" +
      "  Cannot verify the target database before deploying. Set them, or set\n" +
      "  SKIP_DEPLOY_PREFLIGHT=true if you genuinely mean to skip this.",
  );
  process.exit(1);
}

// --- what the app requires ---------------------------------------------------
// Each entry: the RPC the deployed code calls, and the migration that adds it.
// `args` matters: PostgREST resolves overloads by ARGUMENT NAME, so probing a
// function with the wrong parameter names returns PGRST202 ("could not find the
// function") even when it exists. Each probe must therefore use that function's
// real signature, or the check reports a false missing.
const TOKEN_ARG = { p_token: "00000000-0000-0000-0000-000000000000" };

const REQUIRED_RPCS = [
  { fn: "resolve_share_test", migration: "0025", args: TOKEN_ARG, why: "resolves /t/<token> to a test" },
  { fn: "share_test_questions", migration: "0025", args: TOKEN_ARG, why: "the only student path to question content" },
  { fn: "start_share_attempt", migration: "0025", args: TOKEN_ARG, why: "mints the single attempt row" },
  { fn: "start_share_html_attempt", migration: "0026", args: TOKEN_ARG, why: "same, for hosted HTML tests" },
  {
    fn: "finalize_html_test_attempt",
    migration: "0036",
    why: "atomic submit + grading for the hosted-HTML rail",
    args: {
      p_attempt_id: "00000000-0000-0000-0000-000000000000",
      p_student_id: "00000000-0000-0000-0000-000000000000",
      p_skill_scores: [],
      p_exp: 0,
      p_exp_unique_key: "preflight",
    },
  },
  {
    fn: "finalize_test_attempt",
    migration: "0019",
    why: "atomic submit + grading",
    args: {
      p_attempt_id: "00000000-0000-0000-0000-000000000000",
      p_student_id: "00000000-0000-0000-0000-000000000000",
      p_status: "COMPLETED",
      p_excluded: false,
      p_answers: [],
      p_skill_scores: [],
      p_exp: 0,
      p_exp_unique_key: "preflight",
    },
  },
  // 0031 publish gate. These two mutate, as do both finalizers above, and
  // probing any of them is safe for exactly one reason: `anon` holds no
  // EXECUTE grant on them, so the call is refused by the grant before the
  // function body runs. Each migration does its own revoke — 0019 for
  // finalize_test_attempt, 0036 for finalize_html_test_attempt, 0031 for the
  // two below — so the guarantee is per-function, not inherited from one
  // migration. Nothing is updated. Belt and braces, the id below is the
  // all-zeros uuid, which matches no test — so even a hypothetical execution
  // would raise P0002 rather than change a row.
  //
  // Never probe these with a service-role or authenticated key. That would
  // execute them and flip a real test's publish state.
  {
    fn: "set_test_published",
    migration: "0031",
    why: "admin publish/unpublish for DB tests",
    args: { p_test_id: "00000000-0000-0000-0000-000000000000", p_published: false },
  },
  {
    fn: "set_html_test_published",
    migration: "0031",
    why: "admin publish/unpublish for hosted HTML tests",
    args: { p_test_id: "00000000-0000-0000-0000-000000000000", p_published: false },
  },
  // 0032. Read-only sibling of start_share_attempt, called during the /t/<token>
  // Server Component render to check submission state before questions are
  // fetched. anon holds no EXECUTE grant (authenticated only), same shape as
  // the 0031 entries above, so a rejected probe still means PRESENT.
  {
    fn: "share_attempt_state",
    migration: "0032",
    why: "gates the share-link render so a submitted student never gets the question bank serialized",
    args: TOKEN_ARG,
  },
  // 0037. Admin-only "reopen a completed test attempt" RPC — mutates
  // (attempts.superseded_at + an attempt_reopens audit row), same as the
  // 0031 entries above, and probing it is safe for the same reason: 0037
  // does `revoke all on function reopen_test_attempt(uuid, text) from
  // public, anon; grant execute ... to authenticated;` (0037, end of
  // section 4), so anon is refused by the grant before the function body
  // ever runs. Nothing is read or updated. Belt and braces, the id below is
  // the all-zeros uuid, which matches no attempt, so even a hypothetical
  // execution would raise P0002 ("Attempt not found.") rather than touch a
  // row. Args use the RPC's real parameter names (p_attempt_id, p_reason) —
  // see src/lib/data/reopen-attempt.ts, which calls it the same way.
  //
  // Never probe this with an authenticated key. With an ADMIN user's session
  // it would execute and could supersede a real attempt. (A service-role key
  // carries no auth.uid(), so the RPC's own ADMIN check refuses it — but don't
  // rely on that; use the anon key only.)
  {
    fn: "reopen_test_attempt",
    migration: "0037",
    why: "admin-only reopen of a completed test attempt (supersede, don't overwrite)",
    args: {
      p_attempt_id: "00000000-0000-0000-0000-000000000000",
      p_reason: null,
    },
  },
  // 0039 due dates. The two readers are display-only (a failure just hides the
  // badge), but the deployed admin UI calls the two setters, so all four are
  // required. The setters mutate; probing is safe for the same reason as the
  // 0031 entries — 0039 revokes them from public/anon, so the grant refuses
  // the call before the body runs, and the all-zeros id matches no test.
  { fn: "share_test_due_at", migration: "0039", args: TOKEN_ARG, why: "due-date badge on /t/<token>" },
  { fn: "share_html_test_due_at", migration: "0039", args: TOKEN_ARG, why: "due-date badge on hosted tests" },
  {
    fn: "set_test_due_at",
    migration: "0039",
    why: "admin sets a DB test's due date",
    args: { p_test_id: "00000000-0000-0000-0000-000000000000", p_due_at: null },
  },
  {
    fn: "set_html_test_due_at",
    migration: "0039",
    why: "admin sets a hosted test's due date",
    args: { p_test_id: "00000000-0000-0000-0000-000000000000", p_due_at: null },
  },
  // 0040. Read-only, authenticated-only; the review page and the dashboard's
  // "Review N mistakes" button call it.
  {
    fn: "attempt_review",
    migration: "0040",
    why: "per-attempt review: a student's own graded answers, never answer_key",
    args: { p_attempt_id: "00000000-0000-0000-0000-000000000000" },
  },
  // 0041. The leaderboard page now calls only these two; 0041 also revokes
  // `authenticated` from group_xp_leaderboard/group_leaderboard, so a deploy
  // without 0041 would leave students with no working leaderboard at all.
  // Both are read-only and granted to authenticated only.
  {
    fn: "leaderboard_board",
    migration: "0041",
    why: "top-5-plus-own-row leaderboard, all categories",
    args: { p_category: "xp", p_period: "all" },
  },
  { fn: "leaderboard_tier_counts", migration: "0041", args: {}, why: "aggregate XP-tier counts for the rank ladder" },
];

async function probe(fn, args) {
  // Syntactically valid but meaningless arguments. If the function exists we
  // are refused by the grant long before anything is evaluated, so nothing runs
  // and nothing is written.
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: anon,
      Authorization: `Bearer ${anon}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  let code = null;
  try {
    code = (await res.json())?.code ?? null;
  } catch {
    /* empty or non-JSON body still tells us the function responded */
  }
  // PGRST202 is PostgREST's "could not find the function in the schema cache".
  const missing = res.status === 404 || code === "PGRST202";
  return { missing, status: res.status, code };
}

// --- run ---------------------------------------------------------------------
const host = (() => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
})();

console.log(`Preflight: checking database dependencies against ${host}`);

const results = [];
for (const r of REQUIRED_RPCS) {
  try {
    results.push({ ...r, ...(await probe(r.fn, r.args)) });
  } catch (err) {
    console.error(
      `✗ Could not reach ${host} while probing ${r.fn}: ${err.message}\n` +
        "  Refusing to deploy against a database that cannot be verified.",
    );
    process.exit(1);
  }
}

const missing = results.filter((r) => r.missing);

for (const r of results) {
  const mark = r.missing ? "✗" : "✓";
  const state = r.missing
    ? `MISSING (needs migration ${r.migration})`
    : `present (HTTP ${r.status}${r.code ? `, ${r.code}` : ""})`;
  console.log(`  ${mark} ${r.fn} — ${state}`);
}

if (missing.length === 0) {
  console.log("✓ All required database functions are present. Safe to deploy.");
  process.exit(0);
}

const needed = [...new Set(missing.map((m) => m.migration))].sort();
console.error(
  `\n✗ DEPLOY BLOCKED — ${missing.length} required function(s) missing from ${host}.\n\n` +
    `  Deploying now ships code that calls functions this database does not have.\n` +
    `  Depending on which are missing that breaks opening or starting a test, or\n` +
    `  leaves an admin action silently failing.\n\n` +
    `  Missing migration(s): ${needed.join(", ")}\n` +
    `  Follow the production migration runbook in docs/ — apply the migrations,\n` +
    `  then deploy. Do not bypass this to "get the deploy out".\n`,
);
process.exit(1);
