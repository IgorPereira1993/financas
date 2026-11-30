-- Apply once to an existing project after backing up the database.
-- Legacy plaintext passwords are removed; new passwords are handled by Supabase Auth.

begin;

alter table public.users
  add column if not exists email text,
  add column if not exists username text,
  add column if not exists family_id uuid references public.families(id) on delete cascade,
  add column if not exists family_key text,
  add column if not exists auth_user_id uuid references auth.users(id) on delete cascade;

do $$
declare
  family_id_value uuid;
  family_key_value text;
  role_constraint record;
begin
  if exists (select 1 from public.users where family_id is null) then
    loop
      family_key_value := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
      exit when not exists (
        select 1 from public.families where upper(invite_code) = family_key_value
      );
    end loop;

    insert into public.families (name, invite_code)
    values ('Família existente', family_key_value)
    returning id into family_id_value;

    update public.users
    set family_id = family_id_value,
        family_key = family_key_value
    where family_id is null;
  end if;

  for role_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.users'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.users drop constraint %I', role_constraint.conname);
  end loop;

  alter table public.users
    add constraint users_role_check
    check (role in ('owner', 'member', 'custom', 'husband', 'wife'));
end;
$$;

do $$
declare
  old_policy record;
begin
  for old_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'families', 'users', 'categories', 'credit_cards', 'incomes',
        'expenses', 'installment_groups', 'financial_goals', 'installments'
      )
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      old_policy.policyname, old_policy.schemaname, old_policy.tablename
    );
  end loop;
end;
$$;

create unique index if not exists users_auth_user_id_key
  on public.users(auth_user_id)
  where auth_user_id is not null;

alter table public.users drop column if exists password;

create or replace function public.current_family_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select family_id
  from public.users
  where auth_user_id = auth.uid()
  limit 1
$$;

create or replace function public.is_family_member_for_user(target_user_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select exists (
    select 1
    from public.users target
    join public.users member on member.family_id = target.family_id
    where target.id::text = target_user_id
      and member.auth_user_id = auth.uid()
  )
$$;

create or replace function public.handle_auth_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  existing_profile public.users%rowtype;
  selected_family_id uuid;
  selected_family_key text;
  selected_family_name text;
  selected_role text;
  display_name text;
  username_value text;
  profile_id_type oid;
begin
  if new.email_confirmed_at is null then
    return new;
  end if;

  if exists (
    select 1 from public.users where auth_user_id = new.id
  ) then
    return new;
  end if;

  select * into existing_profile
  from public.users
  where lower(email) = lower(new.email)
  limit 1
  for update;

  if found then
    if existing_profile.auth_user_id is not null and existing_profile.auth_user_id <> new.id then
      raise exception 'This profile is already linked to another authenticated account';
    end if;

    update public.users
    set auth_user_id = new.id
    where id::text = existing_profile.id::text;
    return new;
  end if;

  display_name := nullif(trim(new.raw_user_meta_data ->> 'name'), '');
  username_value := nullif(lower(trim(new.raw_user_meta_data ->> 'username')), '');
  selected_family_key := upper(trim(coalesce(new.raw_user_meta_data ->> 'family_key', '')));

  if selected_family_key <> '' then
    select id, invite_code into selected_family_id, selected_family_key
    from public.families
    where upper(invite_code) = selected_family_key
    limit 1;

    if selected_family_id is null then
      raise exception 'The family invitation code is invalid';
    end if;
    selected_role := 'member';
  else
    selected_family_name := nullif(trim(new.raw_user_meta_data ->> 'family_name'), '');
    if selected_family_name is null then
      raise exception 'A family name or invitation code is required';
    end if;

    loop
      selected_family_key := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
      exit when not exists (
        select 1 from public.families where upper(invite_code) = selected_family_key
      );
    end loop;

    insert into public.families (name, invite_code, created_by)
    values (selected_family_name, selected_family_key, new.id)
    returning id into selected_family_id;
    selected_role := 'owner';
  end if;

  select atttypid into profile_id_type
  from pg_attribute
  where attrelid = 'public.users'::regclass
    and attname = 'id'
    and not attisdropped;

  if profile_id_type = 'uuid'::regtype then
    insert into public.users (
      id, auth_user_id, family_id, name, email, username, family_key, role, avatar, color
    ) values (
      new.id,
      new.id,
      selected_family_id,
      coalesce(display_name, split_part(new.email, '@', 1)),
      lower(new.email),
      username_value,
      selected_family_key,
      selected_role,
      '👤',
      '#3b82f6'
    );
  else
    execute '
      insert into public.users (
        id, auth_user_id, family_id, name, email, username, family_key, role, avatar, color
      ) values (
        $1::text, $2, $3, $4, $5, $6, $7, $8, $9, $10
      )'
      using new.id, new.id, selected_family_id,
        coalesce(display_name, split_part(new.email, '@', 1)),
        lower(new.email), username_value, selected_family_key, selected_role,
        '👤', '#3b82f6';
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_profile_created on auth.users;
create trigger on_auth_user_profile_created
  after insert or update of email_confirmed_at on auth.users
  for each row execute function public.handle_auth_user_profile();

revoke all on function public.current_family_id() from public, anon;
revoke all on function public.is_family_member_for_user(text) from public, anon;
revoke all on function public.handle_auth_user_profile() from public, anon, authenticated;
grant execute on function public.current_family_id() to authenticated;
grant execute on function public.is_family_member_for_user(text) to authenticated;

alter table public.families enable row level security;
alter table public.users enable row level security;
alter table public.categories enable row level security;
alter table public.credit_cards enable row level security;
alter table public.incomes enable row level security;
alter table public.expenses enable row level security;
alter table public.installment_groups enable row level security;
alter table public.financial_goals enable row level security;

create policy families_read_own_family on public.families
  for select to authenticated using (id = public.current_family_id());

create policy users_read_same_family on public.users
  for select to authenticated using (family_id = public.current_family_id());
create policy users_update_own_profile on public.users
  for update to authenticated
  using (auth_user_id = auth.uid())
  with check (auth_user_id = auth.uid());

create policy categories_read_authenticated on public.categories
  for select to authenticated using (true);

create policy credit_cards_family_access on public.credit_cards
  for all to authenticated
  using (public.is_family_member_for_user(user_id::text))
  with check (public.is_family_member_for_user(user_id::text));

create policy incomes_family_access on public.incomes
  for all to authenticated
  using (public.is_family_member_for_user(user_id::text))
  with check (public.is_family_member_for_user(user_id::text));

create policy expenses_family_access on public.expenses
  for all to authenticated
  using (public.is_family_member_for_user(user_id::text))
  with check (public.is_family_member_for_user(user_id::text));

create policy installment_groups_family_access on public.installment_groups
  for all to authenticated
  using (public.is_family_member_for_user(user_id::text))
  with check (public.is_family_member_for_user(user_id::text));

create policy financial_goals_family_access on public.financial_goals
  for all to authenticated
  using (public.is_family_member_for_user(user_id::text))
  with check (public.is_family_member_for_user(user_id::text));

revoke all on public.families, public.users, public.categories, public.credit_cards,
  public.incomes, public.expenses, public.installment_groups, public.financial_goals
  from public, anon, authenticated;

grant select on public.families, public.users to authenticated;
grant update (name, avatar, color) on public.users to authenticated;
grant select on public.categories to authenticated;
grant select, insert, update, delete on public.credit_cards, public.incomes,
  public.expenses, public.installment_groups, public.financial_goals to authenticated;

do $$
begin
  if to_regclass('public.installments') is not null then
    execute 'alter table public.installments enable row level security';
    execute 'revoke all on public.installments from public, anon, authenticated';
  end if;
end;
$$;

commit;

select name as family_name, invite_code as legacy_family_invite_code
from public.families
where name = 'Família existente'
order by created_at desc
limit 1;
