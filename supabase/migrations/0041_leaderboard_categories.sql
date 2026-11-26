-- =============================================================================
-- 0041_leaderboard_categories.sql
--
-- RANKING_AND_MOTIVATION.md is explicit and non-negotiable: "Public leaderboards
-- show only the top 5 per category. Every student can always see their own
-- exact rank and score privately... the full bottom-of-list ranking of
-- classmates is never shown publicly." The leaderboard page today calls
-- group_xp_leaderboard() (0013/0015/0023), which returns EVERY group member's
-- row to the client and lets the browser slice/sort/hide them. That is UI
-- hiding, not server-side enforcement (CLAUDE.md: "Gate before the fetch, or
-- in the RPC") — any student can open devtools and read the whole group's XP,
-- names, and streaks. This migration fixes that by moving the top-5 + own-row
-- cut, and all six ranking categories, into one SECURITY DEFINER RPC that
-- NEVER returns a row outside [top 5] ∪ {caller}.
--
-- WHAT THIS MIGRATION DOES
--   1. leaderboard_board(p_category, p_period) — the only function that reads
--      group peers' data. Six categories (xp, top_score, most_improved,
--      most_active, streak, vocab), three periods (week/month/all; ignored by
--      most_improved and streak, which are not meaningfully windowed). Always
--      scoped to the caller's OWN group and role STUDENT, excludes
--      soft-deleted profiles (0023), returns ZERO rows for a caller with no
--      group. Returns only rows ranked 1..5 plus the caller's own row, plus
--      the qualifying group size (so the UI can render "#9 of 14").
--   2. leaderboard_tier_counts() — aggregate COUNTS per XP tier for the
--      caller's group (all-time XP, same 9-tier ladder the client already
--      renders). No names, no individual rows — just a number per tier — so
--      the tier ladder in the UI stops reconstructing itself from a full
--      member list and leaks nothing.
--   3. Revoke `authenticated`'s execute grant on the two leaderboard RPCs this
--      replaces (group_xp_leaderboard, group_leaderboard) — confirmed via grep
--      that nothing outside src/app/leaderboard/page.tsx and
--      src/lib/data/leaderboard.ts calls them, and both are being rewritten in
--      this same change to call the new RPC instead. Per CLAUDE.md, functions
--      are never dropped — only their grant is revoked, so the bodies remain
--      inspectable and trivially restorable if anything still needed them.
--
-- NAMING: "First L." (first name + last initial), per
-- RANKING_AND_MOTIVATION.md's explicit example ("Aziz K."), NOT the full-name
-- product decision baked into group_xp_leaderboard's comment (0013) — that
-- comment predates this spec file and is now superseded for the new RPC only;
-- group_xp_leaderboard() itself is left byte-for-byte alone (not dropped),
-- just unreachable from the client after step 3's revoke.
--
-- "NO QUALIFYING DATA -> ABSENT" RULE (applies to every category): a student
-- never appears on a category with zero/undefined data for it — not just
-- most_improved (which needs scores in both months to even compute a delta).
-- Zero current streak, zero results this period, zero XP this period, fewer
-- than 3 graded vocab exercises: all absent rather than shown at the bottom.
-- This is a direct extension of "never embarrass weak students" — a visible
-- zero reads as a public failure grade; a quiet absence does not.
--
-- VOCABULARY CHAMPION METRIC — WHY user_progress, NOT student_vocab_item_state:
-- VOCABULARY_SYSTEM.md defines a real NEW/LEARNING/REVIEWED/MASTERED/WEAK
-- state machine on student_vocab_item_state (0001_schema.sql), which would be
-- the natural source for a "mastery" leaderboard. But grep across src/ turns
-- up zero writers to that table (only 0001/0002/0030 reference it, all
-- schema/RLS/grants, no application code) — the live vocab practice flow
-- (QuizShell, src/lib/data/activity-exp.ts) actually writes to
-- `user_progress` (0004_vocab_quiz.sql: user_id, unit_id, exercise_type,
-- score, total, completed_at) instead. Ranking against a table nobody writes
-- to would make this category permanently empty for every real student.
-- "Vocabulary champion" is therefore each student's overall vocab-exercise
-- ACCURACY: sum(score)/sum(total) across their user_progress rows in the
-- selected period, with a floor of >= 3 completed exercises before a student
-- qualifies at all. The floor exists for the same reason group_leaderboard's
-- avg_accuracy isn't gameable by a single lucky attempt: without it, one
-- 1-question 100% exercise would outrank a student with 40 solid reviews.
--
-- MOST IMPROVED METRIC — reuses PROGRESS_TRACKING.md's metric verbatim, not a
-- new one: per-skill (this calendar month's avg result_skill_scores.accuracy)
-- minus (last calendar month's avg), for every skill where the student has at
-- least one graded, non-excluded result in BOTH months. The leaderboard metric
-- is the average of that delta across the student's qualifying skills (a
-- single rankable number); the per-skill deltas themselves remain exactly
-- PROGRESS_TRACKING.md's "Monthly improvement" definition, not reinvented.
-- Students with no skill qualifying in both months do not appear (there is
-- nothing to compare).
--
-- LONGEST STREAK METRIC — reuses the EXACT gaps-and-islands current-streak
-- computation 0023_soft_delete_profiles.sql already derived from
-- points_ledger (and that src/lib/data/use-streak.ts independently mirrors in
-- JS for the student's own streak) — not the `streaks` table, which no
-- application code writes to (same "dead table" problem as
-- student_vocab_item_state; confirmed via grep). Using a column nobody
-- maintains would make every streak permanently 0.
--
-- RANK MOVEMENT (xp category only) — ranks the group by cumulative ALL-TIME
-- XP as of now vs. as of (now() - 7 days), using points_ledger.created_at,
-- independent of whichever period tab (week/month/all) the student has
-- selected — "movement vs last week" is a property of standing, not of the
-- currently-viewed window. A student with no points_ledger rows older than 7
-- days is labelled 'new' rather than given a (possibly huge, shame-flavoured)
-- rank delta against a rank they didn't really hold a week ago.
--
-- TIE HANDLING — standard competition ranking (1,2,2,4): rank() is computed
-- over the metric ALONE so tied students share a rank number, exactly as
-- RANKING_AND_MOTIVATION.md implies by listing categories as rankable ties.
-- A separate, deterministic secondary sort (support_count desc, display_name
-- asc, student_id asc) governs DISPLAY ORDER among tied rows only — it never
-- feeds the rank() window, so it cannot split a tie into different numbers.
--
-- SAFE TO RE-RUN: every statement is `create or replace function`,
-- `revoke ... from ...` (idempotent), or inside the verification DO block.
-- No DDL drops or mutates student data; this migration touches no table.
-- =============================================================================

-- =============================================================================
-- 1. leaderboard_board(p_category, p_period)
-- =============================================================================

create or replace function leaderboard_board(p_category text, p_period text default 'all')
returns table (
  rank          int,
  student_id    uuid,
  display_name  text,
  metric        numeric,
  support_count int,
  is_me         boolean,
  group_size    int,
  xp_total      bigint,
  movement_dir  text,
  movement_n    int
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
-- ^ The RETURNS TABLE columns (student_id, metric, xp_total, ...) are also
-- plpgsql variables, so unqualified references in the CTEs below (e.g.
-- `select student_id ... order by xp_total`) would raise 42702 "ambiguous"
-- on every call. Resolve those names to the query's columns.
declare
  v_uid           uuid := auth.uid();
  v_period_start  timestamptz;
begin
  if p_category not in ('xp', 'top_score', 'most_improved', 'most_active', 'streak', 'vocab') then
    raise exception 'Unknown leaderboard category.' using errcode = 'P0002';
  end if;
  if p_period not in ('week', 'month', 'all') then
    raise exception 'Unknown leaderboard period.' using errcode = 'P0002';
  end if;

  -- Period window used by xp / top_score / most_active / vocab. most_improved
  -- and streak compute their own fixed windows (calendar months; live streak)
  -- and ignore this entirely — the client hides the period control for them.
  if p_period = 'week' then
    v_period_start := now() - interval '7 days';
  elsif p_period = 'month' then
    v_period_start := now() - interval '30 days';
  else
    v_period_start := null; -- 'all'
  end if;

  if v_uid is null then
    return; -- not signed in: zero rows, same as "no group".
  end if;

  -- =========================================================================
  -- Category: XP (points_ledger), with rank-movement vs 7 days ago.
  -- =========================================================================
  if p_category = 'xp' then
    return query
    with grp as (
      select group_id from profiles where id = v_uid
    ),
    members as (
      select
        p.id,
        (p.first_name || ' ' ||
          case when length(p.last_name) > 0 then left(p.last_name, 1) || '.' else '' end
        ) as display_name
      from profiles p
      join grp on grp.group_id is not null and p.group_id = grp.group_id
      where p.role = 'STUDENT' and p.deleted_at is null
    ),
    totals as (
      select
        m.id as student_id,
        m.display_name,
        coalesce(sum(pl.points) filter (
          where v_period_start is null or pl.created_at >= v_period_start), 0)::numeric as metric,
        coalesce(count(pl.id) filter (
          where v_period_start is null or pl.created_at >= v_period_start), 0)::int as support_count,
        coalesce(sum(pl.points), 0)::bigint as xp_total,
        coalesce(sum(pl.points) filter (where pl.created_at <= now() - interval '7 days'), 0)::bigint as past_xp,
        bool_or(pl.created_at <= now() - interval '7 days') as had_history
      from members m
      left join points_ledger pl on pl.student_id = m.id
      group by m.id, m.display_name
    ),
    ranked_now as (
      select student_id, rank() over (order by xp_total desc) as rnk_now
      from totals
    ),
    ranked_past as (
      select student_id, rank() over (order by past_xp desc) as rnk_past
      from totals
    ),
    qualified as (
      select t.*, rn.rnk_now, rp.rnk_past
      from totals t
      join ranked_now rn on rn.student_id = t.student_id
      join ranked_past rp on rp.student_id = t.student_id
      where t.metric > 0 -- "no qualifying data -> absent": zero XP this window
    ),
    agg as (
      select
        q.student_id,
        q.display_name,
        q.metric,
        q.support_count,
        q.xp_total,
        case
          when not q.had_history then 'new'
          when (q.rnk_past - q.rnk_now) > 0 then 'up'
          when (q.rnk_past - q.rnk_now) < 0 then 'down'
          else null
        end as movement_dir,
        case
          when not q.had_history then null
          else abs(q.rnk_past - q.rnk_now)::int
        end as movement_n
      from qualified q
    ),
    ranked as (
      select agg.*, rank() over (order by metric desc)::int as rnk,
        row_number() over (order by metric desc, support_count desc, display_name asc, student_id asc) as rn
      from agg
    )
    select
      r.rnk, r.student_id, r.display_name, r.metric, r.support_count,
      (r.student_id = v_uid), gs.group_size, r.xp_total, r.movement_dir, r.movement_n
    from ranked r, (select count(*)::int as group_size from ranked) gs
    -- rn, not rnk: rank() ties would let the whole group through (e.g. 14
    -- students all on a 1-day streak share rank 1). Display rank stays rnk.
    where r.rn <= 5 or r.student_id = v_uid
    order by r.rnk asc, r.support_count desc, r.display_name asc, r.student_id asc;
    return;
  end if;

  -- =========================================================================
  -- Category: Top score (average per-skill accuracy, blended for ranking).
  -- =========================================================================
  if p_category = 'top_score' then
    return query
    with grp as (
      select group_id from profiles where id = v_uid
    ),
    members as (
      select
        p.id,
        (p.first_name || ' ' ||
          case when length(p.last_name) > 0 then left(p.last_name, 1) || '.' else '' end
        ) as display_name
      from profiles p
      join grp on grp.group_id is not null and p.group_id = grp.group_id
      where p.role = 'STUDENT' and p.deleted_at is null
    ),
    agg as (
      select
        m.id as student_id,
        m.display_name,
        avg(rss.accuracy)::numeric as metric,
        count(distinct r.id)::int as support_count
      from members m
      join results r on r.student_id = m.id and r.excluded_from_progress = false
        and (v_period_start is null or r.created_at >= v_period_start)
      join result_skill_scores rss on rss.result_id = r.id
      group by m.id, m.display_name
      having count(distinct r.id) > 0
    ),
    ranked as (
      select agg.*, rank() over (order by metric desc)::int as rnk,
        row_number() over (order by metric desc, support_count desc, display_name asc, student_id asc) as rn,
        null::bigint as xp_total, null::text as movement_dir, null::int as movement_n
      from agg
    )
    select
      r.rnk, r.student_id, r.display_name, r.metric, r.support_count,
      (r.student_id = v_uid), gs.group_size, r.xp_total, r.movement_dir, r.movement_n
    from ranked r, (select count(*)::int as group_size from ranked) gs
    -- rn, not rnk: rank() ties would let the whole group through (e.g. 14
    -- students all on a 1-day streak share rank 1). Display rank stays rnk.
    where r.rn <= 5 or r.student_id = v_uid
    order by r.rnk asc, r.support_count desc, r.display_name asc, r.student_id asc;
    return;
  end if;

  -- =========================================================================
  -- Category: Most improved — PROGRESS_TRACKING.md's monthly metric verbatim,
  -- averaged across the student's skills that have data in BOTH months.
  -- Period tab is ignored (always "this month vs last month").
  -- =========================================================================
  if p_category = 'most_improved' then
    return query
    with grp as (
      select group_id from profiles where id = v_uid
    ),
    members as (
      select
        p.id,
        (p.first_name || ' ' ||
          case when length(p.last_name) > 0 then left(p.last_name, 1) || '.' else '' end
        ) as display_name
      from profiles p
      join grp on grp.group_id is not null and p.group_id = grp.group_id
      where p.role = 'STUDENT' and p.deleted_at is null
    ),
    skill_month as (
      select
        rss.skill_area,
        r.student_id,
        date_trunc('month', r.created_at) as month_bucket,
        avg(rss.accuracy) as avg_acc
      from results r
      join result_skill_scores rss on rss.result_id = r.id
      join members m on m.id = r.student_id
      where r.excluded_from_progress = false
      group by rss.skill_area, r.student_id, date_trunc('month', r.created_at)
    ),
    this_m as (
      select * from skill_month where month_bucket = date_trunc('month', now())
    ),
    last_m as (
      select * from skill_month where month_bucket = date_trunc('month', now() - interval '1 month')
    ),
    deltas as (
      select tm.student_id, (tm.avg_acc - lm.avg_acc) as delta
      from this_m tm
      join last_m lm on lm.student_id = tm.student_id and lm.skill_area = tm.skill_area
    ),
    vagg as (
      select student_id, avg(delta)::numeric as metric, count(*)::int as support_count
      from deltas
      group by student_id
    ),
    agg as (
      select m.id as student_id, m.display_name, v.metric, v.support_count
      from members m
      join vagg v on v.student_id = m.id
    ),
    ranked as (
      select agg.*, rank() over (order by metric desc)::int as rnk,
        row_number() over (order by metric desc, support_count desc, display_name asc, student_id asc) as rn,
        null::bigint as xp_total, null::text as movement_dir, null::int as movement_n
      from agg
    )
    select
      r.rnk, r.student_id, r.display_name, r.metric, r.support_count,
      (r.student_id = v_uid), gs.group_size, r.xp_total, r.movement_dir, r.movement_n
    from ranked r, (select count(*)::int as group_size from ranked) gs
    -- rn, not rnk: rank() ties would let the whole group through (e.g. 14
    -- students all on a 1-day streak share rank 1). Display rank stays rnk.
    where r.rn <= 5 or r.student_id = v_uid
    order by r.rnk asc, r.support_count desc, r.display_name asc, r.student_id asc;
    return;
  end if;

  -- =========================================================================
  -- Category: Most active — completed (submitted, non-superseded) attempts
  -- across every attempt kind (task/test/hosted-html/vocab), i.e. the same
  -- "total completed tasks" PROGRESS_TRACKING.md counts, just summed instead
  -- of broken out by category for this single rankable number.
  -- =========================================================================
  if p_category = 'most_active' then
    return query
    with grp as (
      select group_id from profiles where id = v_uid
    ),
    members as (
      select
        p.id,
        (p.first_name || ' ' ||
          case when length(p.last_name) > 0 then left(p.last_name, 1) || '.' else '' end
        ) as display_name
      from profiles p
      join grp on grp.group_id is not null and p.group_id = grp.group_id
      where p.role = 'STUDENT' and p.deleted_at is null
    ),
    activity as (
      select a.student_id, count(*)::int as cnt
      from attempts a
      join members m on m.id = a.student_id
      where a.submitted_at is not null
        and a.superseded_at is null
        and (v_period_start is null or a.submitted_at >= v_period_start)
      group by a.student_id
    ),
    agg as (
      select m.id as student_id, m.display_name, act.cnt::numeric as metric, act.cnt as support_count
      from members m
      join activity act on act.student_id = m.id
      where act.cnt > 0
    ),
    ranked as (
      select agg.*, rank() over (order by metric desc)::int as rnk,
        row_number() over (order by metric desc, support_count desc, display_name asc, student_id asc) as rn,
        null::bigint as xp_total, null::text as movement_dir, null::int as movement_n
      from agg
    )
    select
      r.rnk, r.student_id, r.display_name, r.metric, r.support_count,
      (r.student_id = v_uid), gs.group_size, r.xp_total, r.movement_dir, r.movement_n
    from ranked r, (select count(*)::int as group_size from ranked) gs
    -- rn, not rnk: rank() ties would let the whole group through (e.g. 14
    -- students all on a 1-day streak share rank 1). Display rank stays rnk.
    where r.rn <= 5 or r.student_id = v_uid
    order by r.rnk asc, r.support_count desc, r.display_name asc, r.student_id asc;
    return;
  end if;

  -- =========================================================================
  -- Category: Longest streak — live current-streak (gaps-and-islands over
  -- points_ledger), same computation as 0023's group_xp_leaderboard and the
  -- client-side useStreak() hook. Period tab ignored (always "right now").
  -- =========================================================================
  if p_category = 'streak' then
    return query
    with grp as (
      select group_id from profiles where id = v_uid
    ),
    members as (
      select
        p.id,
        (p.first_name || ' ' ||
          case when length(p.last_name) > 0 then left(p.last_name, 1) || '.' else '' end
        ) as display_name
      from profiles p
      join grp on grp.group_id is not null and p.group_id = grp.group_id
      where p.role = 'STUDENT' and p.deleted_at is null
    ),
    active_days as (
      select distinct pl.student_id, (pl.created_at at time zone 'UTC')::date as d
      from points_ledger pl
      join members m on m.id = pl.student_id
    ),
    islands as (
      select
        student_id,
        d,
        (d - (row_number() over (partition by student_id order by d))::int) as grp
      from active_days
    ),
    current_streak as (
      select student_id, count(*)::int as streak
      from islands
      group by student_id, grp
      having max(d) >= (now() at time zone 'UTC')::date - 1
         and max(d) <= (now() at time zone 'UTC')::date
    ),
    agg as (
      select m.id as student_id, m.display_name, cs.streak::numeric as metric, cs.streak as support_count
      from members m
      join current_streak cs on cs.student_id = m.id
      where cs.streak > 0
    ),
    ranked as (
      select agg.*, rank() over (order by metric desc)::int as rnk,
        row_number() over (order by metric desc, support_count desc, display_name asc, student_id asc) as rn,
        null::bigint as xp_total, null::text as movement_dir, null::int as movement_n
      from agg
    )
    select
      r.rnk, r.student_id, r.display_name, r.metric, r.support_count,
      (r.student_id = v_uid), gs.group_size, r.xp_total, r.movement_dir, r.movement_n
    from ranked r, (select count(*)::int as group_size from ranked) gs
    -- rn, not rnk: rank() ties would let the whole group through (e.g. 14
    -- students all on a 1-day streak share rank 1). Display rank stays rnk.
    where r.rn <= 5 or r.student_id = v_uid
    order by r.rnk asc, r.support_count desc, r.display_name asc, r.student_id asc;
    return;
  end if;

  -- =========================================================================
  -- Category: Vocabulary champion — overall accuracy across user_progress
  -- rows (the table the live QuizShell vocab flow actually writes), floor of
  -- 3 completed exercises to qualify. See header comment for why not
  -- student_vocab_item_state (never written to by any application code).
  -- =========================================================================
  if p_category = 'vocab' then
    return query
    with grp as (
      select group_id from profiles where id = v_uid
    ),
    members as (
      select
        p.id,
        (p.first_name || ' ' ||
          case when length(p.last_name) > 0 then left(p.last_name, 1) || '.' else '' end
        ) as display_name
      from profiles p
      join grp on grp.group_id is not null and p.group_id = grp.group_id
      where p.role = 'STUDENT' and p.deleted_at is null
    ),
    vocab_agg as (
      select
        up.user_id as student_id,
        (sum(up.score)::numeric / sum(up.total)) as metric,
        count(*)::int as support_count
      from user_progress up
      join members m on m.id = up.user_id
      where (v_period_start is null or up.completed_at >= v_period_start)
      group by up.user_id
      having count(*) >= 3 and sum(up.total) > 0
    ),
    agg as (
      select m.id as student_id, m.display_name, v.metric, v.support_count
      from members m
      join vocab_agg v on v.student_id = m.id
    ),
    ranked as (
      select agg.*, rank() over (order by metric desc)::int as rnk,
        row_number() over (order by metric desc, support_count desc, display_name asc, student_id asc) as rn,
        null::bigint as xp_total, null::text as movement_dir, null::int as movement_n
      from agg
    )
    select
      r.rnk, r.student_id, r.display_name, r.metric, r.support_count,
      (r.student_id = v_uid), gs.group_size, r.xp_total, r.movement_dir, r.movement_n
    from ranked r, (select count(*)::int as group_size from ranked) gs
    -- rn, not rnk: rank() ties would let the whole group through (e.g. 14
    -- students all on a 1-day streak share rank 1). Display rank stays rnk.
    where r.rn <= 5 or r.student_id = v_uid
    order by r.rnk asc, r.support_count desc, r.display_name asc, r.student_id asc;
    return;
  end if;
end;
$$;

revoke all on function leaderboard_board(text, text) from public, anon;
grant execute on function leaderboard_board(text, text) to authenticated;

-- =============================================================================
-- 2. leaderboard_tier_counts() — aggregate XP-tier counts for the group.
--
-- Mirrors the client's TIERS ladder (src/app/leaderboard/page.tsx) exactly:
-- iron 0 / bronze 200 / silver 500 / gold 900 / platinum 1400 / diamond 2000 /
-- master 2800 / grandmaster 3800 / challenger 5000, all-time XP. Returns a
-- count per tier for every active STUDENT in the caller's group (unlike
-- leaderboard_board, there is no top-5 cut here — a bucket COUNT names no
-- individual, so there is nothing to leak). Zero rows for a caller with no
-- group, same as leaderboard_board.
-- =============================================================================

create or replace function leaderboard_tier_counts()
returns table (
  tier_key text,
  cnt      int
)
language sql
stable
security definer
set search_path = public
as $$
  with grp as (
    select group_id from profiles where id = auth.uid()
  ),
  members as (
    select p.id
    from profiles p
    join grp on grp.group_id is not null and p.group_id = grp.group_id
    where p.role = 'STUDENT' and p.deleted_at is null
  ),
  totals as (
    select m.id, coalesce(sum(pl.points), 0)::bigint as xp_total
    from members m
    left join points_ledger pl on pl.student_id = m.id
    group by m.id
  ),
  bucketed as (
    select case
      when xp_total >= 5000 then 'challenger'
      when xp_total >= 3800 then 'grandmaster'
      when xp_total >= 2800 then 'master'
      when xp_total >= 2000 then 'diamond'
      when xp_total >= 1400 then 'platinum'
      when xp_total >= 900  then 'gold'
      when xp_total >= 500  then 'silver'
      when xp_total >= 200  then 'bronze'
      else 'iron'
    end as tier_key
    from totals
  )
  select tier_key, count(*)::int as cnt
  from bucketed
  group by tier_key;
$$;

revoke all on function leaderboard_tier_counts() from public, anon;
grant execute on function leaderboard_tier_counts() to authenticated;

-- =============================================================================
-- 3. Retire the two RPCs this migration replaces. NOT dropped (CLAUDE.md:
--    migrations are additive; never remove working code outright) — only
--    `authenticated`'s execute grant is revoked, so the function bodies stay
--    inspectable/restorable but are no longer reachable from the client.
--
--    Confirmed via grep ('group_leaderboard\|group_xp_leaderboard' across
--    src/) that the ONLY callers were src/app/leaderboard/page.tsx (direct
--    RPC call) and src/lib/data/leaderboard.ts's getGroupLeaderboard() (an
--    exported-but-unused helper — grepped separately, zero importers) — both
--    rewritten in this same change to call leaderboard_board() instead.
-- =============================================================================

-- From public and anon too: neither was ever revoked from PUBLIC (functions
-- get PUBLIC execute by default on create), so revoking `authenticated` alone
-- would leave them callable via PUBLIC and the #3 check below would abort.
revoke execute on function group_xp_leaderboard() from public, anon, authenticated;
revoke execute on function group_leaderboard() from public, anon, authenticated;

-- =============================================================================
-- Verification — fail loudly if any invariant above did not take.
-- =============================================================================

do $$
begin
  -- #1 — leaderboard_board exists, is SECURITY DEFINER with a fixed search_path,
  -- closed to anon, open to authenticated.
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'leaderboard_board'
  ) then
    raise exception '0041 invariant violated: leaderboard_board was not created';
  end if;
  if not (
    select p.prosecdef from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'leaderboard_board'
  ) then
    raise exception '0041 invariant violated: leaderboard_board is not SECURITY DEFINER';
  end if;
  if has_function_privilege('anon', 'public.leaderboard_board(text, text)', 'execute') then
    raise exception '0041 invariant violated: anon must not execute leaderboard_board';
  end if;
  if not has_function_privilege('authenticated', 'public.leaderboard_board(text, text)', 'execute') then
    raise exception '0041 invariant violated: authenticated must be able to execute leaderboard_board';
  end if;

  -- #2 — leaderboard_tier_counts exists, SECURITY DEFINER, closed to anon,
  -- open to authenticated.
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'leaderboard_tier_counts'
  ) then
    raise exception '0041 invariant violated: leaderboard_tier_counts was not created';
  end if;
  if has_function_privilege('anon', 'public.leaderboard_tier_counts()', 'execute') then
    raise exception '0041 invariant violated: anon must not execute leaderboard_tier_counts';
  end if;
  if not has_function_privilege('authenticated', 'public.leaderboard_tier_counts()', 'execute') then
    raise exception '0041 invariant violated: authenticated must be able to execute leaderboard_tier_counts';
  end if;

  -- #3 — the two retired RPCs still exist (never dropped) but authenticated's
  -- execute grant is gone.
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'group_xp_leaderboard'
  ) then
    raise exception '0041 invariant violated: group_xp_leaderboard must not be dropped';
  end if;
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'group_leaderboard'
  ) then
    raise exception '0041 invariant violated: group_leaderboard must not be dropped';
  end if;
  if has_function_privilege('authenticated', 'public.group_xp_leaderboard()', 'execute') then
    raise exception '0041 invariant violated: authenticated must no longer execute group_xp_leaderboard';
  end if;
  if has_function_privilege('authenticated', 'public.group_leaderboard()', 'execute') then
    raise exception '0041 invariant violated: authenticated must no longer execute group_leaderboard';
  end if;

  -- #4 — structural guard: leaderboard_board must still contain the top-5-or-
  -- own-row cut on every return path (cheap pattern check, same spirit as
  -- 0037's #4b), so a future edit can't silently widen it back to "return
  -- everyone".
  if (select count(*) from regexp_matches(
        pg_get_functiondef('public.leaderboard_board(text, text)'::regprocedure),
        'where r\.rn <= 5 or r\.student_id = v_uid', 'g'
      )) <> 6 then
    raise exception '0041 invariant violated: leaderboard_board must cap every one of its 6 categories to top-5-or-own-row';
  end if;

  raise notice '0041_leaderboard_categories.sql: all invariants verified.';
end $$;
