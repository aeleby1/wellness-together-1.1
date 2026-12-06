-- Starter schema for a future Supabase integration. Not wired to the local app.
create table public.profiles (id uuid primary key references auth.users on delete cascade, display_name text not null);
create table public.friendships (requester uuid references public.profiles on delete cascade, recipient uuid references public.profiles on delete cascade, accepted boolean not null default false, primary key(requester,recipient), check(requester<>recipient));
create table public.goals (id uuid primary key default gen_random_uuid(), owner uuid not null references public.profiles on delete cascade, title text not null, kind text not null, target numeric not null check(target>0), starts date not null, ends date not null check(ends>=starts));
create table public.goal_members (goal_id uuid references public.goals on delete cascade, user_id uuid references public.profiles on delete cascade, personal_target numeric check(personal_target>0), primary key(goal_id,user_id));
create table public.shared_checkins (id uuid primary key default gen_random_uuid(), goal_id uuid not null, user_id uuid not null, week date not null, progress numeric, note text, foreign key(goal_id,user_id) references public.goal_members on delete cascade);
create table public.comments (id uuid primary key default gen_random_uuid(), goal_id uuid not null, user_id uuid not null, body text not null, created_at timestamptz default now(), foreign key(goal_id,user_id) references public.goal_members on delete cascade);
-- Fail closed until invitation/acceptance RPCs and membership policies are implemented and tested.
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.goals enable row level security;
alter table public.goal_members enable row level security;
alter table public.shared_checkins enable row level security;
alter table public.comments enable row level security;
create policy own_profile on public.profiles for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
-- No client access to social tables yet. Never use a service role key in the browser.
