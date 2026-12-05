-- מעגלי השפעה · חידון חי + מפה (שני שלבים)
-- להריץ ב־Supabase: SQL Editor → New query → להדביק הכול → Run
-- בטוח להריץ שוב (גם אם כבר הרצת גרסה קודמת): הוא רק משלים מה שחסר.

create table if not exists public.games (
  pin         text primary key,
  host        uuid not null default auth.uid(),
  cur         jsonb not null default '{"state":"lobby"}',
  started_at  timestamptz,
  created_at  timestamptz not null default now()
);

create table if not exists public.players (
  pin         text not null references public.games(pin) on delete cascade,
  uid         uuid not null default auth.uid(),
  name        text not null check (char_length(name) between 1 and 20),
  score       int  not null default 0,
  last        jsonb,
  created_at  timestamptz not null default now(),
  primary key (pin, uid)
);

create table if not exists public.answers (
  pin         text not null references public.games(pin) on delete cascade,
  q           int  not null,
  uid         uuid not null default auth.uid(),
  a           int  not null check (a between 0 and 3),
  created_at  timestamptz not null default now(),
  primary key (pin, q, uid)
);

-- גרסה 2: נתוני התנהגות על כל תשובה (זמנים בטלפון, במילישניות מרגע הופעת השאלה)
alter table public.answers add column if not exists first_pick_ms int;  -- הסימון הראשון
alter table public.answers add column if not exists last_pick_ms  int;  -- הסימון האחרון לפני אישור
alter table public.answers add column if not exists confirm_ms    int;  -- לחיצה על אישור
alter table public.answers add column if not exists changes       int not null default 0; -- כמה פעמים החליף סימון

-- כל לחיצה על תשובה (גם כאלה שהוחלפו ולא אושרו)
create table if not exists public.picks (
  id          bigint generated always as identity primary key,
  pin         text not null references public.games(pin) on delete cascade,
  q           int  not null,
  uid         uuid not null default auth.uid(),
  a           int  not null check (a between 0 and 3),
  ms          int  not null,
  created_at  timestamptz not null default now()
);
create index if not exists picks_lookup on public.picks (pin, q, uid);

-- סבבים: מה הייתה התשובה הנכונה ומתי השאלה התחילה (המנחה כותב בחשיפה)
create table if not exists public.rounds (
  pin         text not null references public.games(pin) on delete cascade,
  q           int  not null,
  question    text,
  opts        jsonb,
  correct     int,
  started_at  timestamptz,
  primary key (pin, q)
);
alter table public.rounds add column if not exists accounts text[];  -- החשבונות שהשאלה עוסקת בהם

-- זמן תחילת שאלה נקבע בשרת, כדי שהניקוד לפי מהירות יהיה הוגן
create or replace function public.stamp_question() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.cur->>'state' = 'question'
     and (old.cur->>'state' is distinct from 'question' or old.cur->>'q' is distinct from new.cur->>'q') then
    new.started_at := now();
  end if;
  return new;
end $$;
drop trigger if exists games_stamp on public.games;
create trigger games_stamp before update on public.games
  for each row execute function public.stamp_question();

-- זמן התשובה תמיד של השרת (אי אפשר לרמות)
create or replace function public.stamp_answer() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  return new;
end $$;
drop trigger if exists answers_stamp on public.answers;
create trigger answers_stamp before insert on public.answers
  for each row execute function public.stamp_answer();
drop trigger if exists picks_stamp on public.picks;
create trigger picks_stamp before insert on public.picks
  for each row execute function public.stamp_answer();

-- הרשאות
grant select, insert, update, delete on public.games, public.players, public.answers, public.picks, public.rounds to authenticated;
alter table public.games   enable row level security;
alter table public.players enable row level security;
alter table public.answers enable row level security;
alter table public.picks   enable row level security;
alter table public.rounds  enable row level security;

drop policy if exists "read games" on public.games;
drop policy if exists "host creates" on public.games;
drop policy if exists "host updates" on public.games;
drop policy if exists "host deletes" on public.games;
create policy "read games"   on public.games for select to authenticated using (true);
create policy "host creates" on public.games for insert to authenticated with check (host = auth.uid());
create policy "host updates" on public.games for update to authenticated using (host = auth.uid()) with check (host = auth.uid());
create policy "host deletes" on public.games for delete to authenticated using (host = auth.uid());

drop policy if exists "read players" on public.players;
drop policy if exists "join game" on public.players;
drop policy if exists "host scores" on public.players;
create policy "read players" on public.players for select to authenticated using (true);
create policy "join game"    on public.players for insert to authenticated
  with check (uid = auth.uid() and score = 0 and last is null);
create policy "host scores"  on public.players for update to authenticated
  using (exists (select 1 from public.games g where g.pin = players.pin and g.host = auth.uid()));

drop policy if exists "read answers" on public.answers;
drop policy if exists "answer once" on public.answers;
create policy "read answers" on public.answers for select to authenticated using (true);
create policy "answer once"  on public.answers for insert to authenticated
  with check (
    uid = auth.uid()
    and exists (select 1 from public.games g
                where g.pin = answers.pin
                  and g.cur->>'state' = 'question'
                  and (g.cur->>'q')::int = answers.q)
  );

drop policy if exists "host reads picks" on public.picks;
drop policy if exists "pick while open" on public.picks;
create policy "host reads picks" on public.picks for select to authenticated
  using (uid = auth.uid() or exists (select 1 from public.games g where g.pin = picks.pin and g.host = auth.uid()));
create policy "pick while open"  on public.picks for insert to authenticated
  with check (
    uid = auth.uid()
    and exists (select 1 from public.games g
                where g.pin = picks.pin
                  and g.cur->>'state' = 'question'
                  and (g.cur->>'q')::int = picks.q)
  );

drop policy if exists "read rounds" on public.rounds;
drop policy if exists "host writes rounds" on public.rounds;
create policy "read rounds"        on public.rounds for select to authenticated using (true);
create policy "host writes rounds" on public.rounds for all to authenticated
  using (exists (select 1 from public.games g where g.pin = rounds.pin and g.host = auth.uid()))
  with check (exists (select 1 from public.games g where g.pin = rounds.pin and g.host = auth.uid()));

-- תצוגה לניתוח: שורה לכל שחקן בכל שאלה
-- ב־SQL Editor:  select * from answer_log order by pin, question_no, name;   (ואז Export → CSV)
create or replace view public.answer_log with (security_invoker = true) as
select
  r.pin,
  r.q + 1                                   as question_no,
  r.question,
  p.name,
  r.opts->>r.correct                        as correct_answer,
  r.opts->>a.a                              as final_answer,
  (a.a is not null)                         as confirmed,
  (a.a = r.correct)                         as is_correct,
  a.first_pick_ms,
  a.last_pick_ms,
  a.confirm_ms,
  a.confirm_ms - a.last_pick_ms             as hesitation_ms,   -- מהסימון האחרון עד אישור
  a.changes,
  round(extract(epoch from (a.created_at - r.started_at)) * 1000) as server_ms,
  (select string_agg(distinct r.opts->>pk.a, ' | ')
     from public.picks pk
    where pk.pin = r.pin and pk.q = r.q and pk.uid = p.uid
      and pk.a is distinct from a.a)        as marked_not_chosen,
  (select string_agg((r.opts->>pk.a) || ' @' || pk.ms || 'ms', ' → ' order by pk.ms)
     from public.picks pk
    where pk.pin = r.pin and pk.q = r.q and pk.uid = p.uid) as pick_sequence,
  p.uid
from public.rounds r
join public.players p on p.pin = r.pin
left join public.answers a on a.pin = r.pin and a.q = r.q and a.uid = p.uid;

-- עדכונים בזמן אמת
do $$
begin
  begin alter publication supabase_realtime add table public.games;   exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.players; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.answers; exception when duplicate_object then null; end;
end $$;

-- ================= מעקב במפה (שלב 2) =================
create table if not exists public.events (
  id          bigint generated always as identity primary key,
  session     text not null check (char_length(session) <= 64),
  type        text not null check (char_length(type) <= 32),
  account     text check (char_length(account) <= 64),
  detail      jsonb,
  ms          int,                       -- מילישניות מתחילת הביקור
  created_at  timestamptz not null default now()
);
alter table public.events add column if not exists pin    text;  -- קוד המשחק, כשהגיעו מהחידון
alter table public.events add column if not exists player text;  -- מזהה השחקן בחידון
create index if not exists events_player on public.events (pin, player);
create index if not exists events_type on public.events (type);
create index if not exists events_session on public.events (session);

grant insert on public.events to anon, authenticated;
alter table public.events enable row level security;
-- מבקרים יכולים רק לכתוב. אף אחד מבחוץ לא יכול לקרוא (את הנתונים רואים ב־SQL Editor).
drop policy if exists "visitors write events" on public.events;
create policy "visitors write events" on public.events for insert to anon, authenticated
  with check (pg_column_size(detail) < 4000);

-- ===== תצוגות לניתוח (security_invoker: מבחוץ הן ריקות, ב־SQL Editor רואים הכול) =====

-- על אילו משפיענים הסתכלו, לחצו ופתחו פרופיל
create or replace view public.viz_accounts with (security_invoker = true) as
select
  account,
  max(detail->>'name')                                                         as name,
  (array['מוזיקה','קולנוע וטלוויזיה','ספורט','מותגים וחברות','אופנה ויופי','אנשי ציבור','מדיה','יוצרי תוכן','אחר'])
    [max((detail->>'cat')::int) + 1]                                           as category,
  max((detail->>'rank')::int)                                                  as world_rank,
  count(*) filter (where type = 'hover')                                       as hovers,
  round(sum((detail->>'dwell_ms')::int) filter (where type = 'hover') / 1000.0, 1) as hover_seconds,
  count(*) filter (where type = 'pin')                                         as clicks,
  count(*) filter (where type = 'pin' and detail->>'src' = 'map')              as clicks_map,
  count(*) filter (where type = 'pin' and detail->>'src' = 'search')           as clicks_search,
  count(*) filter (where type = 'pin' and detail->>'src' = 'list')             as clicks_list,
  count(*) filter (where type = 'profile_open')                                as profile_opens,
  count(distinct session)                                                      as visitors
from public.events
where account is not null
group by account;

-- מה חיפשו
create or replace view public.viz_searches with (security_invoker = true) as
select lower(detail->>'query')            as query,
       count(*)                           as times,
       count(distinct session)            as visitors,
       round(avg((detail->>'results')::int), 1) as avg_results
from public.events
where type = 'search'
group by lower(detail->>'query');

-- סינונים ובחירות: קטגוריה, בעולם/בישראל, טופ N, מדינה, תנועה, מגירות
create or replace view public.viz_filters with (security_invoker = true) as
select type                                                  as control,
       coalesce(detail->>'cat', detail->>'value', detail->>'on', detail->>'id', '(ביטול)') as value,
       count(*)                                              as times,
       count(distinct session)                               as visitors
from public.events
where type in ('category', 'scope', 'topn', 'country', 'motion', 'drawer')
group by 1, 2;

-- כל ביקור בשורה
create or replace view public.viz_sessions with (security_invoker = true) as
select session,
       min(created_at)                                           as started,
       round(max(ms) / 1000.0)                                   as seconds,
       count(*) filter (where type = 'hover')                    as hovers,
       count(*) filter (where type = 'pin')                      as clicks,
       count(*) filter (where type = 'search')                   as searches,
       count(*) filter (where type = 'category')                 as category_filters,
       count(*) filter (where type = 'profile_open')             as profile_opens,
       string_agg(account, ' → ' order by ms) filter (where type = 'pin') as click_path
from public.events
group by session;

-- דוגמאות:
-- select * from viz_accounts order by hover_seconds desc nulls last limit 30;
-- select * from viz_accounts order by profile_opens desc, clicks desc limit 30;
-- select * from viz_searches order by times desc;
-- select * from viz_filters order by control, times desc;
-- select * from viz_sessions order by started desc;

-- ===== שני השלבים יחד: החידון והמפה של אותו שחקן =====

-- שורה לכל שחקן: איך שיחק בחידון ומה עשה במפה אחרי
create or replace view public.player_journey with (security_invoker = true) as
with quiz as (
  select p.pin, p.uid::text as player, p.name, p.score,
         count(*) filter (where a.a = r.correct)  as correct,
         count(r.q)                               as questions,
         round(avg(a.confirm_ms))                 as avg_confirm_ms,
         coalesce(sum(a.changes), 0)              as total_changes
  from public.players p
  join public.rounds r on r.pin = p.pin
  left join public.answers a on a.pin = r.pin and a.q = r.q and a.uid = p.uid
  group by p.pin, p.uid, p.name, p.score
), map as (
  select pin, player,
         round(max(ms) / 1000.0)                                              as map_seconds,
         count(*) filter (where type = 'pin')                                 as map_clicks,
         count(*) filter (where type = 'search')                              as map_searches,
         count(*) filter (where type = 'category')                            as map_category_filters,
         count(*) filter (where type = 'profile_open')                        as profile_opens,
         round(sum((detail->>'dwell_ms')::int) filter (where type = 'card_view') / 1000.0, 1) as card_seconds,
         string_agg(account, ' → ' order by ms) filter (where type = 'pin')  as click_path
  from public.events
  where player is not null
  group by pin, player
)
select q.pin, q.name, q.score, q.correct, q.questions, q.avg_confirm_ms, q.total_changes,
       (m.player is not null) as opened_map,
       m.map_seconds, m.map_clicks, m.map_searches, m.map_category_filters, m.profile_opens, m.card_seconds, m.click_path,
       q.player
from quiz q
left join map m on m.pin = q.pin and m.player = q.player;

-- שורה לכל שחקן בכל שאלה: האם בדק במפה את החשבונות של השאלה, ואיך זה קשור לזה שטעה או צדק
create or replace view public.quiz_followup with (security_invoker = true) as
select r.pin,
       r.q + 1                                                   as question_no,
       r.question,
       p.name,
       (a.a = r.correct)                                         as was_correct,
       a.changes                                                 as changes_in_quiz,
       count(e.id) filter (where e.type = 'pin')                 as map_clicks_on_these,
       round(sum((e.detail->>'dwell_ms')::int) filter (where e.type = 'card_view') / 1000.0, 1) as card_seconds_on_these,
       count(e.id) filter (where e.type = 'profile_open')        as profile_opens_on_these,
       string_agg(distinct e.account, ', ')                      as accounts_checked
from public.rounds r
join public.players p on p.pin = r.pin
left join public.answers a on a.pin = r.pin and a.q = r.q and a.uid = p.uid
left join public.events e on e.pin = r.pin and e.player = p.uid::text and e.account = any(r.accounts)
group by r.pin, r.q, r.question, p.name, a.a, r.correct, a.changes;

-- דוגמאות:
-- select * from player_journey order by pin, score desc;
-- select was_correct, avg(map_clicks_on_these) as clicks, avg(card_seconds_on_these) as seconds
--   from quiz_followup group by was_correct;          -- מי שטעה בודק יותר?

grant select on public.answer_log, public.player_journey, public.quiz_followup to authenticated;

-- ================= דשבורד וסוף משחק =================
create table if not exists public.dashboard_keys (key text primary key, created_at timestamptz not null default now());
alter table public.dashboard_keys enable row level security;
revoke all on public.dashboard_keys from anon, authenticated;
-- להוספת קוד גישה (לא לשמור בריפו):  insert into public.dashboard_keys(key) values ('<הקוד שלך>');
-- הפונקציות dashboard(p_key, p_pin), feed_runs(p_key, p_limit), host_network(p_pin) ו־my_summary(p_pin) כבר מותקנות בפרויקט.
