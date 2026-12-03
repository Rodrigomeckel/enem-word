-- ENEM Master — ETAPA 1: contas e login (projeto Supabase "Enem-master")
-- Como usar: Supabase → SQL Editor → New query → cole este arquivo inteiro → Run.
-- Pode rodar de novo sem problema (é idempotente).
-- Cadastro SEM e-mail: o site cria a conta com um e-mail interno (usuario@enemmaster.app) que nunca recebe mensagem.
-- Por isso, em Authentication → Sign In / Providers → Email, DESLIGUE "Confirm email". Depois, quando formos criar o resto
-- (questões, simulados, XP...), rodamos o supabase/schema.sql — ele é compatível com este.

-- ───────── perfis (1 linha por conta) ─────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  avatar jsonb not null default '{}'::jsonb,
  xp integer not null default 0 check (xp >= 0),
  coins integer not null default 0 check (coins >= 0),
  questions_answered integer not null default 0,
  questions_correct integer not null default 0,
  simulados_completed integer not null default 0,
  essays_written integer not null default 0,
  streak integer not null default 0,
  best_streak integer not null default 0,
  last_study_date date,
  role text not null default 'student' check (role in ('student','admin')),
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists nome text;   -- nome de exibição ("João Victor")

-- usuário único sem diferenciar maiúsculas ("Luna" e "luna" são o mesmo)
create unique index if not exists profiles_username_lower_idx on public.profiles (lower(username));

-- ───────── novo usuário → cria o perfil automaticamente ─────────
-- Cadastro pelo site: usa o username/nome escolhidos.
-- Login com Google: gera um username a partir do e-mail (ex.: joao.silva@x.com → joaosilva) e usa o nome da conta Google.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_nome text := nullif(btrim(coalesce(meta->>'nome', meta->>'full_name', meta->>'name', '')), '');
  v_user text := nullif(btrim(coalesce(meta->>'username', '')), '');
  v_base text;
  v_tries int := 0;
begin
  if v_user is not null then
    if v_user !~ '^[A-Za-z0-9_]{3,20}$' then raise exception 'username_invalido'; end if;
    if exists (select 1 from public.profiles where lower(username) = lower(v_user)) then raise exception 'username_em_uso'; end if;
  else
    v_base := left(regexp_replace(lower(split_part(coalesce(new.email, ''), '@', 1)), '[^a-z0-9_]', '', 'g'), 14);
    if length(v_base) < 3 then v_base := 'aluno'; end if;
    v_user := v_base;
    while exists (select 1 from public.profiles where lower(username) = v_user) and v_tries < 30 loop
      v_tries := v_tries + 1;
      v_user := v_base || (1000 + floor(random() * 9000))::int;
    end loop;
  end if;
  insert into public.profiles (id, username, nome) values (new.id, v_user, coalesce(v_nome, v_user));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────── funções usadas pela tela de login ─────────
-- "esse usuário está livre?" (cadastro, em tempo real)
create or replace function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_username, '') ~ '^[A-Za-z0-9_]{3,20}$'
     and not exists (select 1 from public.profiles where lower(username) = lower(p_username))
$$;

-- login por usuário: devolve o e-mail da conta (o interno, ou o do Google). O Supabase Auth autentica por e-mail
create or replace function public.email_for_username(p_username text) returns text
language sql stable security definer set search_path = public, auth as $$
  select u.email::text from public.profiles p join auth.users u on u.id = p.id
  where lower(p.username) = lower(btrim(p_username)) limit 1
$$;

revoke all on function public.username_available(text) from public;
revoke all on function public.email_for_username(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.email_for_username(text) to anon, authenticated;

-- ───────── segurança (RLS) ─────────
alter table public.profiles enable row level security;

drop policy if exists "perfil: dono lê" on public.profiles;
create policy "perfil: dono lê" on public.profiles for select using (auth.uid() = id);

drop policy if exists "perfil: dono edita" on public.profiles;
create policy "perfil: dono edita" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- o próprio usuário só pode alterar avatar e nome; XP, moedas etc. só o servidor altera
revoke update on public.profiles from authenticated, anon;
grant update (avatar, nome) on public.profiles to authenticated;
