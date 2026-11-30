-- COLABORADORES: el panel del equipo deja de ser "cualquier cuenta logueada" y pasa a ser
-- "las personas que el dueño agregó a la lista". Se entra con un enlace que llega por mail (sin contraseña).
-- Se corre UNA vez en Supabase → SQL Editor → New query → pegar todo → Run. Se puede volver a correr sin problema.

-- 1) La lista de colaboradores
create table if not exists colaboradores (
  email      text primary key,
  nombre     text,
  rol        text not null default 'colaborador' check (rol in ('dueño', 'colaborador')),
  agregado   timestamptz not null default now()
);
alter table colaboradores enable row level security;

-- El dueño (Facundo). Si entrás con otro mail, cambialo acá antes de correr.
insert into colaboradores (email, nombre, rol) values ('facuarregui77@gmail.com', 'Facundo Arregui', 'dueño')
on conflict (email) do update set rol = 'dueño';

-- 2) ¿Quien está logueado es del equipo? ¿Es el dueño?
create or replace function es_colaborador() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from colaboradores where lower(email) = lower(auth.jwt() ->> 'email'));
$$;
create or replace function es_dueno() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from colaboradores where lower(email) = lower(auth.jwt() ->> 'email') and rol = 'dueño');
$$;
-- Para la pantalla de entrada: avisa si un mail está en la lista (no muestra nada más)
create or replace function mail_habilitado(correo text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from colaboradores where lower(email) = lower(trim(correo)));
$$;
grant execute on function mail_habilitado(text) to anon, authenticated;

-- 3) Permisos de la lista: la ve el equipo; agrega y saca solo el dueño
drop policy if exists "equipo ve la lista" on colaboradores;
drop policy if exists "dueño agrega" on colaboradores;
drop policy if exists "dueño saca" on colaboradores;
drop policy if exists "dueño edita" on colaboradores;
create policy "equipo ve la lista" on colaboradores for select to authenticated using (es_colaborador());
create policy "dueño agrega"       on colaboradores for insert to authenticated with check (es_dueno());
create policy "dueño edita"        on colaboradores for update to authenticated using (es_dueno()) with check (es_dueno());
create policy "dueño saca"         on colaboradores for delete to authenticated using (es_dueno() and rol <> 'dueño');

-- 4) Todo lo que antes podía hacer "cualquier logueado" ahora lo puede hacer solo el equipo
drop policy if exists "alta admin de accesos"    on place_access;
drop policy if exists "edicion admin de accesos" on place_access;
create policy "alta admin de accesos"    on place_access for insert to authenticated with check (es_colaborador());
create policy "edicion admin de accesos" on place_access for update to authenticated using (es_colaborador()) with check (es_colaborador());

drop policy if exists "alta admin de lugares"    on places;
drop policy if exists "edicion admin de lugares" on places;
drop policy if exists "baja admin de lugares"    on places;
create policy "alta admin de lugares"    on places for insert to authenticated with check (es_colaborador());
create policy "edicion admin de lugares" on places for update to authenticated using (es_colaborador()) with check (es_colaborador());
create policy "baja admin de lugares"    on places for delete to authenticated using (es_colaborador());

drop policy if exists "baja admin de reviews" on reviews;
create policy "baja admin de reviews" on reviews for delete to authenticated using (es_colaborador());

drop policy if exists "lectura admin de sugerencias"    on access_suggestions;
drop policy if exists "moderacion admin de sugerencias" on access_suggestions;
drop policy if exists "baja admin de sugerencias"       on access_suggestions;
create policy "lectura admin de sugerencias"    on access_suggestions for select to authenticated using (es_colaborador());
create policy "moderacion admin de sugerencias" on access_suggestions for update to authenticated using (es_colaborador()) with check (es_colaborador());
create policy "baja admin de sugerencias"       on access_suggestions for delete to authenticated using (es_colaborador());

drop policy if exists "lectura admin de errores" on app_errors;
drop policy if exists "baja admin de errores"    on app_errors;
create policy "lectura admin de errores" on app_errors for select to authenticated using (es_colaborador());
create policy "baja admin de errores"    on app_errors for delete to authenticated using (es_colaborador());

drop policy if exists "fotos alta admin"    on storage.objects;
drop policy if exists "fotos borrado admin" on storage.objects;
create policy "fotos alta admin"    on storage.objects for insert to authenticated with check (bucket_id = 'place-photos' and es_colaborador());
create policy "fotos borrado admin" on storage.objects for delete to authenticated using (bucket_id = 'place-photos' and es_colaborador());
