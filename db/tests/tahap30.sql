-- Tes Tahap 30: oauth_codes tidak dapat diakses peran app_user (hanya peran pemilik via endpoint token).
\set ON_ERROR_STOP on
begin;
insert into users (id, email, password_hash) values ('11111111-1111-1111-1111-111111111111', 'a@test.local', 'x');
insert into oauth_codes (code_hash, user_id, client_id, redirect_uri, code_challenge, expires_at)
  values ('h', '11111111-1111-1111-1111-111111111111', 'c', 'app://cb', repeat('a', 43), now() + interval '2 minutes');
do $$ begin
  perform set_config('role', 'app_user', true);
  begin perform 1 from oauth_codes; raise exception 'GAGAL: app_user seharusnya tidak bisa membaca oauth_codes';
  exception when insufficient_privilege then raise notice 'OK   app_user tidak punya akses ke oauth_codes'; end;
end $$;
reset role;
do $$ begin
  begin insert into oauth_codes (code_hash, user_id, client_id, redirect_uri, code_challenge, expires_at)
    values ('h2', '11111111-1111-1111-1111-111111111111', 'c', 'app://cb', 'pendek', now());
    raise exception 'GAGAL: code_challenge pendek harus ditolak';
  exception when check_violation then raise notice 'OK   code_challenge harus berformat S256 (43 karakter)'; end;
end $$;
rollback;
