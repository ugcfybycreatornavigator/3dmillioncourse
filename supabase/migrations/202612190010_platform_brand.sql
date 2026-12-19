-- Preserve administrator-defined names on existing installations.
alter table public.settings alter column brand set default '3dmillionaire';
update public.settings set brand = '3dmillionaire'
where id = 1 and lower(btrim(brand)) = 'courseflow';
