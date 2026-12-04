-- Proteção dos pares do Amigo Secreto FDA: somente chaves individuais podem descriptografar os resultados.
-- Gerado a partir das funções verificadas no Supabase em 04/12/2026.
-- Os códigos são aleatórios, criados no navegador do participante, e não são armazenados em texto simples.
ALTER TABLE amigo_secreto.membros
  ADD COLUMN IF NOT EXISTS chave_publica_pgp text,
  ADD COLUMN IF NOT EXISTS chave_privada_protegida text,
  ADD COLUMN IF NOT EXISTS codigo_pessoal_hash text,
  ADD COLUMN IF NOT EXISTS resultado_criptografado bytea;

CREATE OR REPLACE FUNCTION public.fda_amigo_aceitar_seguro(p_convite text, p_navegador text, p_chave_publica text, p_chave_privada text, p_codigo_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r record;
BEGIN
 IF p_convite is null or p_convite !~ '^[0-9a-f]{48}$' or p_navegador is null or p_navegador !~ '^[0-9a-f]{64}$' or p_codigo_hash is null or p_codigo_hash !~ '^[0-9a-f]{64}$' THEN
  RAISE EXCEPTION 'Dados de confirmação inválidos';
 END IF;
 IF length(p_chave_publica)>8000 or length(p_chave_privada)>16000 or p_chave_publica NOT LIKE '-----BEGIN PGP PUBLIC KEY BLOCK-----%' OR p_chave_privada NOT LIKE '-----BEGIN PGP PRIVATE KEY BLOCK-----%' THEN
  RAISE EXCEPTION 'Chaves criptográficas inválidas';
 END IF;
 PERFORM extensions.dearmor(p_chave_publica);
 SELECT m.id,m.nome,m.grupo,m.telefone INTO r FROM amigo_secreto.membros m JOIN amigo_secreto.grupos g ON g.id=m.grupo
 WHERE m.convite_hash=encode(extensions.digest(p_convite,'sha256'),'hex') AND m.ativo AND m.navegador_hash IS NULL AND g.modo='pendente'
 FOR UPDATE OF m;
 IF NOT FOUND THEN RAISE EXCEPTION 'Convite inválido ou já utilizado'; END IF;
 UPDATE amigo_secreto.membros SET navegador_hash=encode(extensions.digest(p_navegador,'sha256'),'hex'),convite_hash=null,convite_recusado=false,
 chave_publica_pgp=p_chave_publica,chave_privada_protegida=p_chave_privada,codigo_pessoal_hash=p_codigo_hash
 WHERE id=r.id;
 RETURN jsonb_build_object('id',r.id,'nome',r.nome,'telefone',r.telefone);
END $function$;

CREATE OR REPLACE FUNCTION public.fda_amigo_confirmar_revelacao(p_codigo text, p_navegador text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF p_codigo is null or p_codigo !~ '^[0-9a-f]{24}$' OR p_navegador is null or p_navegador !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Código inválido'; END IF;
 UPDATE amigo_secreto.membros SET visualizado=true,codigo_hash=null WHERE
 codigo_hash=encode(extensions.digest(p_codigo,'sha256'),'hex') AND navegador_hash=encode(extensions.digest(p_navegador,'sha256'),'hex') AND NOT visualizado AND resultado_criptografado IS NOT NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Resultado já consultado ou link inválido'; END IF;
 RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION public.fda_amigo_consultar_cifrado(p_secret text, p_codigo_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r jsonb;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM amigo_secreto.admin WHERE segredo=p_secret) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
 IF p_codigo_hash is null OR p_codigo_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Código pessoal inválido'; END IF;
 SELECT jsonb_build_object('id',m.id,'nome',m.nome,'grupo',g.nome,'modo',g.modo,'chave',m.chave_privada_protegida,'cifrado',encode(m.resultado_criptografado,'base64')) INTO r
 FROM amigo_secreto.membros m JOIN amigo_secreto.grupos g ON g.id=m.grupo WHERE m.codigo_pessoal_hash=p_codigo_hash AND m.ativo AND m.resultado_criptografado IS NOT NULL AND g.modo IN ('teste','oficial');
 IF r IS NULL THEN RAISE EXCEPTION 'Nenhum resultado encontrado para este código'; END IF;
 RETURN r;
END $function$;

CREATE OR REPLACE FUNCTION public.fda_amigo_grupo(p_secret text, p_action text, p_grupo uuid DEFAULT NULL::uuid, p_id uuid DEFAULT NULL::uuid, p_nome text DEFAULT NULL::text, p_telefone text DEFAULT NULL::text, p_confirmacao text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m text; ids uuid[]; dest uuid[]; n int; i int; c text; r jsonb;
begin
if not exists(select 1 from amigo_secreto.admin where segredo=p_secret) then raise exception 'Acesso negado'; end if;
if p_action='criar' then insert into amigo_secreto.grupos(nome) values(trim(p_nome)) returning id into p_grupo;
elsif p_action='grupos' then return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'nome',nome,'modo',modo) order by nome),'[]'::jsonb) from amigo_secreto.grupos);
end if;
select modo into m from amigo_secreto.grupos where id=p_grupo for update;
if not found then raise exception 'Selecione um grupo'; end if;
if p_action in ('adicionar','remover','teste','oficial') and m<>'pendente' then raise exception 'Zere o sorteio deste grupo primeiro'; end if;
if p_action='adicionar' then
if coalesce(length(trim(p_nome)),0)=0 or p_telefone is null or p_telefone !~ '^55[0-9]{10,11}$' then raise exception 'Dados inválidos'; end if;
insert into amigo_secreto.membros(grupo,nome,telefone) values(p_grupo,trim(p_nome),p_telefone) on conflict(grupo,telefone) do update set ativo=true,nome=excluded.nome;
elsif p_action='vincular' then
if m<>'pendente' then raise exception 'Para alterar o vínculo de um sorteio já realizado, primeiro zere o sorteio. O resultado criptografado está protegido pelo código pessoal anterior.'; end if;

c:=encode(extensions.gen_random_bytes(24),'hex');
update amigo_secreto.membros set convite_hash=encode(extensions.digest(c,'sha256'),'hex'), navegador_hash=null, convite_recusado=false, chave_publica_pgp=null, chave_privada_protegida=null, codigo_pessoal_hash=null where grupo=p_grupo and id=p_id and ativo;
if not found then raise exception 'Participante inválido'; end if;
return jsonb_build_object('codigo',c);
elsif p_action='desvincular' then
if m<>'pendente' then raise exception 'Para alterar o vínculo de um sorteio já realizado, primeiro zere o sorteio. O resultado criptografado está protegido pelo código pessoal anterior.'; end if;
update amigo_secreto.membros set navegador_hash=null, convite_hash=null, convite_recusado=false where grupo=p_grupo and id=p_id and ativo;
if not found then raise exception 'Participante inválido'; end if;
elsif p_action='remover' then update amigo_secreto.membros set ativo=false where grupo=p_grupo and id=p_id;
elsif p_action in ('teste','oficial') then
if exists(select 1 from amigo_secreto.membros where grupo=p_grupo and ativo and (navegador_hash is null or chave_publica_pgp is null or codigo_pessoal_hash is null)) then raise exception 'Todos os participantes precisam aceitar o convite e guardar seu código pessoal antes do sorteio'; end if;
select array_agg(id order by id) into ids from amigo_secreto.membros where grupo=p_grupo and ativo;
n:=coalesce(array_length(ids,1),0); if n<2 then raise exception 'Mínimo de dois participantes'; end if;
loop select array_agg(x order by gen_random_uuid()) into dest from unnest(ids) x; exit when not exists(select 1 from generate_subscripts(ids,1) j where ids[j]=dest[j]); end loop;
for i in 1..n loop update amigo_secreto.membros a set sorteado=null,resultado_criptografado=extensions.pgp_pub_encrypt((select s.nome from amigo_secreto.membros s where s.id=dest[i] and s.grupo=p_grupo),extensions.dearmor(a.chave_publica_pgp)),codigo_hash=null,enviado=false,visualizado=false where a.id=ids[i] and a.grupo=p_grupo; end loop;
update amigo_secreto.grupos set modo=p_action, acesso='unico' where id=p_grupo;
elsif p_action='zerar' then
if m='pendente' or (m='oficial' and p_confirmacao is distinct from 'ZERAR OFICIAL') then raise exception 'Confirmação inválida'; end if;
update amigo_secreto.membros set sorteado=null,resultado_criptografado=null,codigo_hash=null,enviado=false,visualizado=false,chave_publica_pgp=null,chave_privada_protegida=null,codigo_pessoal_hash=null,navegador_hash=null,convite_hash=null where grupo=p_grupo;
update amigo_secreto.grupos set modo='pendente',acesso='unico' where id=p_grupo;
elsif p_action='codigo' then
if m='pendente' then raise exception 'Realize o sorteio primeiro'; end if;
if exists(select 1 from amigo_secreto.membros a join amigo_secreto.grupos g on g.id=a.grupo where a.id=p_id and a.grupo=p_grupo and a.visualizado and g.acesso='unico') then raise exception 'Resultado já revelado; não é possível gerar outro código'; end if;
c:=encode(extensions.gen_random_bytes(12),'hex');
update amigo_secreto.membros set codigo_hash=encode(extensions.digest(c,'sha256'),'hex'),enviado=false,visualizado=false where grupo=p_grupo and id=p_id and ativo and resultado_criptografado is not null;
if not found then raise exception 'Participante inválido'; end if;
return jsonb_build_object('codigo',c);
elsif p_action='enviado' then update amigo_secreto.membros set enviado=true where grupo=p_grupo and id=p_id and (codigo_hash is not null or visualizado);
elsif p_action not in ('listar','criar') then raise exception 'Ação inválida'; end if;
select jsonb_build_object('id',g.id,'nome',g.nome,'modo',g.modo,'acesso',g.acesso,'participantes',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'nome',a.nome,'telefone',a.telefone,'enviado',a.enviado,'visualizado',a.visualizado,'vinculado',a.navegador_hash is not null,'convite_recusado',a.convite_recusado) order by a.nome) from amigo_secreto.membros a where a.grupo=g.id and a.ativo),'[]'::jsonb),'agenda',coalesce((select jsonb_agg(jsonb_build_object('nome',a.nome,'telefone',a.telefone) order by a.nome) from amigo_secreto.membros a where a.grupo=g.id and not a.ativo),'[]'::jsonb)) into r from amigo_secreto.grupos g where g.id=p_grupo;
return r;
end $function$;

CREATE OR REPLACE FUNCTION public.fda_amigo_recuperar(p_secret text, p_grupo uuid, p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c text; v_nome text; v_telefone text;
begin
if not exists(select 1 from amigo_secreto.admin where segredo=p_secret) then raise exception 'Acesso negado'; end if;
perform 1 from amigo_secreto.grupos where id=p_grupo and modo in ('teste','oficial') for update;
if not found then raise exception 'Não há sorteio ativo neste grupo'; end if;
select nome,telefone into v_nome,v_telefone from amigo_secreto.membros
where id=p_id and grupo=p_grupo and ativo and resultado_criptografado is not null and visualizado and navegador_hash is not null for update;
if not found then raise exception 'Participante não elegível. Refaça primeiro o vínculo se necessário'; end if;
c:=encode(extensions.gen_random_bytes(12),'hex');
update amigo_secreto.membros set codigo_hash=encode(extensions.digest(c,'sha256'),'hex'),visualizado=false,enviado=false
where id=p_id and grupo=p_grupo;
return jsonb_build_object('codigo',c);
end $function$;

CREATE OR REPLACE FUNCTION public.fda_amigo_revelar_cifrado(p_codigo text, p_navegador text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r jsonb;
BEGIN
 IF p_codigo is null or p_codigo !~ '^[0-9a-f]{24}$' OR p_navegador is null or p_navegador !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Código inválido'; END IF;
 SELECT jsonb_build_object('id',m.id,'nome',m.nome,'grupo',g.nome,'modo',g.modo,'acesso',g.acesso,'telefone',m.telefone,'chave',m.chave_privada_protegida,'cifrado',encode(m.resultado_criptografado,'base64'))
 INTO r FROM amigo_secreto.membros m JOIN amigo_secreto.grupos g ON g.id=m.grupo
 WHERE m.codigo_hash=encode(extensions.digest(p_codigo,'sha256'),'hex') AND m.navegador_hash=encode(extensions.digest(p_navegador,'sha256'),'hex') AND NOT m.visualizado
 AND m.resultado_criptografado IS NOT NULL AND m.chave_privada_protegida IS NOT NULL AND m.ativo AND g.modo IN ('teste','oficial');
 IF r IS NULL THEN RAISE EXCEPTION 'Código inválido, utilizado ou navegador não autorizado'; END IF;
 RETURN r;
END $function$;


REVOKE ALL ON FUNCTION public.fda_amigo_aceitar_seguro(text,text,text,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fda_amigo_revelar_cifrado(text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fda_amigo_confirmar_revelacao(text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fda_amigo_consultar_cifrado(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fda_amigo_aceitar_seguro(text,text,text,text,text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fda_amigo_revelar_cifrado(text,text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fda_amigo_confirmar_revelacao(text,text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fda_amigo_consultar_cifrado(text,text) TO anon, authenticated;
