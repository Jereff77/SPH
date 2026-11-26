-- =====================================================================================
-- Traspaso de depósito de garantía — MIGRACIÓN #2 (ERP SPH v2)           2026-11-24
-- APLICADA en producción el 2026-11-26 (autorización de Jereff del SQL exacto, huella sha256 a672a0900d2a50b7). Texto idéntico al aplicado,
-- salvo esta línea de encabezado. md5(prosrc) en prod: traspasar 9816d370819b616b45dddc4352c10806 · revertir 82334a63c68b34c95a59852c1cf187b8
-- · pago atómico 000ea034fb90deb82d3894ff86761303 · guardia 0661a4964962de382ea886b484a07bde (coinciden con el laboratorio).
-- Cubre los pendientes 6 (rarezas del SQL), 10 (permiso del asistente de soporte) y 11 (un solo uidPago).
--   A) arre_traspasar_deposito : ACTOR_INVALIDO (cuenta sin ficha en catUsers), la idempotencia cuenta solo lo
--      APLICADO y una clave ya revertida responde CLAVE_REVERTIDA, y avisa al candado (G) de que el cambio es suyo.
--   B) arre_revertir_traspaso  : ACTOR_INVALIDO y aviso al candado (G).
--   C) arre_aplicar_pago_atomico: la partida y arre_pagos comparten el MISMO uidPago (#11). Sin otro cambio de conducta.
--   G) Candado en BD (D13 sin ventana de carrera): trigger sobre arrePdpDetalle que rechaza cambiar/borrar la partida
--      de depósito (numPartida = 0) que participa en un traspaso aplicado. Sustituye al «revisar y luego actuar» de la API.
--   H) GRANT SELECT de la tabla de traspasos al rol del asistente de soporte (v2_agente_ro).
-- Ajustes tras la validación adversarial Opus (val-opus.md): M1 el candado también vigila el pago del depósito ORIGEN ya
--   traspasado; M2 la variable del candado se enciende con set_config justo antes de escribir y se APAGA al terminar (la cláusula SET de función no la admite Supabase); B1 el trigger
--   es SECURITY DEFINER; B3 prólogo lock_timeout/statement_timeout y sin begin/commit (como la #1); B4 una clave con alguna
--   fila revertida responde CLAVE_REVERTIDA.
-- NO cambia: datos existentes (0 traspasos), la tabla, sus índices ni las firmas de las 4 funciones.
-- =====================================================================================

-- ---------- 0) Preludio (se aplica dentro de la transacción de la migración; igual que la #1) ---------------------
-- CREATE TRIGGER toma un candado SHARE ROW EXCLUSIVE sobre arrePdpDetalle (y un DROP TRIGGER, ACCESS EXCLUSIVE si se re-aplica):
-- si algo la tiene bloqueada, la migración se aborta en 3 s sin dejar nada a medias, en vez de hacer fila.
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- ---------- A) traspasar ----------
create or replace function public.arre_traspasar_deposito(
  p_id_destino         text,
  p_origenes           text[],
  p_fec_traspaso       date,
  p_nota               text,
  p_confirmado         boolean,
  p_clave_idempotencia uuid
) returns jsonb
language plpgsql
set search_path = public, pg_temp
set lock_timeout = '3s'
as $fn$
declare
  v_actor  uuid;                -- se asigna dentro del bloque (un `sub` que no sea UUID no debe escapar del manejador)
  v_hoy    date    := (now() at time zone 'America/Mexico_City')::date;
  v_nota   text    := btrim(coalesce(p_nota, ''));
  v_dest   record;
  v_dd     record;            -- partida de depósito del destino
  v_mon    text;              -- moneda efectiva del destino
  v_orig   jsonb;             -- candidatos pedidos (foto única, antes de escribir)
  v_bloq   jsonb;
  v_cand   record;
  v_n      integer;
  v_total  numeric := 0;
  v_pm2    numeric;
  v_resta  numeric;
  v_marco  boolean;
  v_id     uuid;
  v_filas  jsonb   := '[]'::jsonb;
  v_pagada boolean := false;
  v_codigo text;
  v_msg    text;
  v_det    text;
begin
  -- 0) actor y parámetros
  begin
    v_actor := auth.uid();
  exception when invalid_text_representation then
    v_actor := null;            -- `sub` que no es UUID => se trata como petición sin actor
  end;
  if v_actor is null then
    raise exception 'SIN_ACTOR' using errcode = 'SPH01', hint = 'auth.uid() es NULL: la petición no trae JWT con sub.';
  end if;
  if not exists (select 1 from public."catUsers" where uid = v_actor) then
    raise exception 'ACTOR_INVALIDO' using errcode = 'SPH01',
      hint = 'Tu cuenta no tiene ficha de usuario en el sistema: pide que te den de alta.';
  end if;
  if p_confirmado is distinct from true then
    raise exception 'CONFIRMACION_REQUERIDA' using errcode = 'SPH01', hint = 'Falta confirmar que el depósito anterior fue recibido.';
  end if;
  if p_clave_idempotencia is null or p_id_destino is null or btrim(p_id_destino) = ''
     or p_origenes is null or cardinality(p_origenes) not between 1 and 10
     or exists (select 1 from unnest(p_origenes) o where o is null or btrim(o) = '')
     or (select count(distinct o) from unnest(p_origenes) o) <> cardinality(p_origenes) then
    raise exception 'PARAMETRO_INVALIDO' using errcode = 'SPH01', hint = 'Destino, orígenes (1 a 10, sin repetir) y clave son obligatorios.';
  end if;
  if p_id_destino = any (p_origenes) then
    raise exception 'ORIGEN_ES_DESTINO' using errcode = 'SPH01', hint = 'Un plan no puede traspasarse a sí mismo.';
  end if;
  if char_length(v_nota) not between 10 and 400 then
    raise exception 'NOTA_INVALIDA' using errcode = 'SPH01', hint = 'La nota debe tener entre 10 y 400 caracteres.';
  end if;
  if p_fec_traspaso is null or p_fec_traspaso > v_hoy or p_fec_traspaso < date '2020-01-01' then
    raise exception 'FECHA_INVALIDA' using errcode = 'SPH01', hint = 'La fecha del traspaso es obligatoria, no puede ser futura ni anterior al 2020-01-01.';
  end if;

  -- el envío con esta clave ya se registró y se revirtió (total o parcialmente): no es «ya aplicado» ni se puede reutilizar
  if exists (select 1 from public.arre_traspasos_deposito t
              where t."claveIdempotencia" = p_clave_idempotencia and t."idArrePdpDestino" = p_id_destino
                and t.estado = 'revertido') then
    raise exception 'CLAVE_REVERTIDA' using errcode = 'SPH01',
      hint = 'Este envío ya se había registrado y fue revertido. Abre el formulario de nuevo para registrar otro traspaso.';
  end if;

  -- 1) idempotencia (D15): mismo envío ya aplicado => devolver lo aplicado
  select count(*), coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'idArrePdpOrigen', t."idArrePdpOrigen",
                                                         'monto', t.monto) order by t.seq), '[]'::jsonb)
    into v_n, v_filas
    from public.arre_traspasos_deposito t
   where t."claveIdempotencia" = p_clave_idempotencia and t."idArrePdpDestino" = p_id_destino
     and t.estado = 'aplicado';
  if v_n > 0 then
    return jsonb_build_object('exito', true, 'codigo', 'YA_APLICADO', 'mensaje', 'Este traspaso ya estaba registrado.',
             'detalles', jsonb_build_object('idDestino', p_id_destino, 'traspasos', v_filas));
  end if;

  -- 2) destino y bloqueo determinista de TODAS las partidas de depósito (D9; mismo orden que aplicar_pago_atomico)
  select p."idArrePdp", p."idArrendador", p."idNavArrend", p."fecInicio", p."Moneda"
    into v_dest from public."arrePdp" p where p."idArrePdp" = p_id_destino and p.status;
  if not found then
    raise exception 'DESTINO_NO_ENCONTRADO' using errcode = 'SPH01', hint = 'El plan destino no existe o está dado de baja.';
  end if;
  if v_dest."fecInicio" is null then
    raise exception 'FECHAS_INVALIDAS' using errcode = 'SPH01', hint = 'El plan destino no tiene fecha de inicio.';
  end if;

  perform 1
     from public."arrePdpDetalle" d
    where d."idArrePdp" = any (array_append(p_origenes, p_id_destino))
      and d."numPartida" = 0 and d.status
      and translate(lower(btrim(coalesce(d.concepto, ''))), 'áéíóú', 'aeiou') like 'deposito%garantia%'
    order by d."idArrePdpDet"
      for update;

  -- el envío con esta clave ya se registró y se revirtió (total o parcialmente): no es «ya aplicado» ni se puede reutilizar
  if exists (select 1 from public.arre_traspasos_deposito t
              where t."claveIdempotencia" = p_clave_idempotencia and t."idArrePdpDestino" = p_id_destino
                and t.estado = 'revertido') then
    raise exception 'CLAVE_REVERTIDA' using errcode = 'SPH01',
      hint = 'Este envío ya se había registrado y fue revertido. Abre el formulario de nuevo para registrar otro traspaso.';
  end if;

  -- 2b) idempotencia (D15) otra vez, YA bajo candado: un doble envío concurrente con la misma clave espera aquí
  --     y, al entrar, ve lo que la otra sesión confirmó => YA_APLICADO (no un error de origen bloqueado/destino pagado).
  select count(*), coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'idArrePdpOrigen', t."idArrePdpOrigen",
                                                         'monto', t.monto) order by t.seq), '[]'::jsonb)
    into v_n, v_filas
    from public.arre_traspasos_deposito t
   where t."claveIdempotencia" = p_clave_idempotencia and t."idArrePdpDestino" = p_id_destino
     and t.estado = 'aplicado';
  if v_n > 0 then
    return jsonb_build_object('exito', true, 'codigo', 'YA_APLICADO', 'mensaje', 'Este traspaso ya estaba registrado.',
             'detalles', jsonb_build_object('idDestino', p_id_destino, 'traspasos', v_filas));
  end if;

  -- 3) partida destino (después del bloqueo)
  select count(*) into v_n
    from public."arrePdpDetalle" d
   where d."idArrePdp" = p_id_destino and d."numPartida" = 0 and d.status
     and translate(lower(btrim(coalesce(d.concepto, ''))), 'áéíóú', 'aeiou') like 'deposito%garantia%';
  if v_n <> 1 then
    raise exception 'DEPOSITO_DESTINO_INVALIDO' using errcode = 'SPH01',
      hint = 'El plan destino debe tener exactamente una partida de depósito.';
  end if;
  select d."idArrePdpDet", d.pm2, d."constM2", d.cantidad, d."fecPago", d.moneda
    into v_dd
    from public."arrePdpDetalle" d
   where d."idArrePdp" = p_id_destino and d."numPartida" = 0 and d.status
     and translate(lower(btrim(coalesce(d.concepto, ''))), 'áéíóú', 'aeiou') like 'deposito%garantia%';

  v_mon := case when upper(btrim(v_dd.moneda)) in ('MXN','USD') then upper(btrim(v_dd.moneda))
                when upper(btrim(v_dest."Moneda")) in ('MXN','USD') then upper(btrim(v_dest."Moneda")) end;
  if v_mon is null then
    raise exception 'MONEDA_INVALIDA' using errcode = 'SPH01', hint = 'El depósito destino no tiene moneda válida (ni el plan).';
  end if;
  if v_dd."constM2" is distinct from 1 then
    raise exception 'DEPOSITO_NO_ESTANDAR' using errcode = 'SPH01', hint = 'El depósito destino no tiene constM2 = 1.';
  end if;
  if v_dd."fecPago" is not null
     or exists (select 1 from public.arre_pagos ap where ap."idArrePdpDet" = v_dd."idArrePdpDet" and ap.estado = 'aplicado') then
    raise exception 'DESTINO_PAGADO' using errcode = 'SPH01', hint = 'El depósito destino ya tiene pago aplicado.';
  end if;
  if v_dd.cantidad is null or v_dd.cantidad <= 0 then
    raise exception 'DESTINO_SIN_SALDO' using errcode = 'SPH01', hint = 'El depósito destino ya está en 0.';
  end if;

  -- 4) orígenes: deben ser candidatos del destino (mismo arrendador, D1, fechas, moneda) y sin bloqueo
  select coalesce(jsonb_agg(jsonb_build_object('id', c."idArrePdp", 'det', c."idArrePdpDet", 'disp', c.disponible,
                                               'cant', c.cantidad, 'depPlan', c."depositoPlan", 'bloq', c.bloqueo)
                            order by array_position(p_origenes, c."idArrePdp")), '[]'::jsonb)
    into v_orig
    from public.arre_traspaso_candidatos(v_dest."idArrendador", v_dest."idNavArrend", v_dest."fecInicio",
                                         v_mon, p_id_destino) c
   where c."idArrePdp" = any (p_origenes);
  if jsonb_array_length(v_orig) <> cardinality(p_origenes) then
    raise exception 'ORIGEN_NO_VALIDO' using errcode = 'SPH01',
      hint = 'Algún origen no es candidato válido de este destino (otro arrendatario, contrato vigente o no relacionado).';
  end if;
  select x into v_bloq from jsonb_array_elements(v_orig) as x where x ->> 'bloq' is not null limit 1;
  if v_bloq is not null then
    raise exception 'ORIGEN_BLOQUEADO' using errcode = 'SPH01', hint = 'Un origen tiene bloqueo.', detail = v_bloq::text;
  end if;
  select coalesce(sum((x ->> 'disp')::numeric), 0) into v_total from jsonb_array_elements(v_orig) as x;
  if v_total > v_dd.cantidad then      -- D3: nunca se traspasa más que el depósito nuevo (sin excedente en v1)
    raise exception 'EXCEDE_DESTINO' using errcode = 'SPH01', hint = 'Lo traspasable supera el depósito destino.',
      detail = jsonb_build_object('total', v_total, 'cantidadDestino', v_dd.cantidad)::text;
  end if;

  -- 5) aplicar (todo o nada: cualquier RAISE posterior deshace el bloque completo)
  perform set_config('sph.traspaso_fn', 'on', true);    -- avisa al candado (G): lo que sigue es del traspaso
  v_pm2 := v_dd.pm2;
  for v_cand in
    select x ->> 'id' as id, x ->> 'det' as det, (x ->> 'disp')::numeric as disp
      from jsonb_array_elements(v_orig) as x
  loop
    v_resta := v_pm2 - v_cand.disp;
    v_marco := (v_resta = 0);
    update public."arrePdpDetalle"
       set pm2 = v_resta,                                                        -- cantidad baja sola (constM2 = 1)
           "fecPago" = case when v_marco then p_fec_traspaso else "fecPago" end, -- D4
           "cantidadAplicada" = case when v_marco then 0 else "cantidadAplicada" end
     where "idArrePdpDet" = v_dd."idArrePdpDet";
    insert into public.arre_traspasos_deposito
      ("idArrePdpOrigen", "idArrePdpDestino", "idDetOrigen", "idDetDestino", "idArrendador", moneda, monto,
       "pm2Antes", "marcoPagada", "fecTraspaso", nota, "confirmadoRecibido", "claveIdempotencia", uid)
    values
      (v_cand.id, p_id_destino, v_cand.det, v_dd."idArrePdpDet", v_dest."idArrendador", v_mon, v_cand.disp,
       v_pm2, v_marco, p_fec_traspaso, v_nota, true, p_clave_idempotencia, v_actor)
    returning id into v_id;
    v_filas  := v_filas || jsonb_build_object('id', v_id, 'idArrePdpOrigen', v_cand.id, 'monto', v_cand.disp);
    v_pm2    := v_resta;
    v_pagada := v_pagada or v_marco;
  end loop;

  perform set_config('sph.traspaso_fn', 'off', true);   -- ya no: el candado vuelve a vigilar el resto de la transacción
  return jsonb_build_object('exito', true, 'codigo', 'EXITO', 'mensaje', 'Depósito traspasado.',
           'detalles', jsonb_build_object('idDestino', p_id_destino, 'total', v_total, 'cantidadRestante', v_pm2,
                                          'pagadaPorTraspaso', v_pagada, 'traspasos', v_filas));
exception
  when sqlstate 'SPH01' then
    get stacked diagnostics v_codigo = message_text, v_msg = pg_exception_hint, v_det = pg_exception_detail;
    return jsonb_build_object('exito', false, 'codigo', v_codigo, 'mensaje', v_msg,
                              'detalles', coalesce(nullif(v_det, '')::jsonb, '{}'::jsonb));
  when lock_not_available then
    return jsonb_build_object('exito', false, 'codigo', 'OCUPADO', 'mensaje', 'Otro usuario está modificando este depósito.');
  when deadlock_detected then         -- p. ej. cruce con un DELETE de plan (FK): se deshace esta operación; se puede reintentar
    return jsonb_build_object('exito', false, 'codigo', 'OCUPADO', 'mensaje', 'Otro usuario está modificando este depósito.');
  when unique_violation then          -- dos envíos simultáneos con la misma clave
    if exists (select 1 from public.arre_traspasos_deposito t
                where t."claveIdempotencia" = p_clave_idempotencia and t."idArrePdpDestino" = p_id_destino
                  and t.estado = 'revertido') then
      return jsonb_build_object('exito', false, 'codigo', 'CLAVE_REVERTIDA',
               'mensaje', 'Este envío ya se había registrado y fue revertido. Abre el formulario de nuevo para registrar otro traspaso.');
    end if;
    select count(*), coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'idArrePdpOrigen', t."idArrePdpOrigen",
                                                           'monto', t.monto) order by t.seq), '[]'::jsonb)
      into v_n, v_filas
      from public.arre_traspasos_deposito t
     where t."claveIdempotencia" = p_clave_idempotencia and t."idArrePdpDestino" = p_id_destino
     and t.estado = 'aplicado';
    if v_n > 0 then
      return jsonb_build_object('exito', true, 'codigo', 'YA_APLICADO', 'mensaje', 'Este traspaso ya estaba registrado.',
               'detalles', jsonb_build_object('idDestino', p_id_destino, 'traspasos', v_filas));
    end if;
    return jsonb_build_object('exito', false, 'codigo', 'ERROR_INTERNO', 'mensaje', 'Error interno.',
                              'detalles', jsonb_build_object('sqlstate', '23505'));
  when others then
    get stacked diagnostics v_msg = message_text;
    return jsonb_build_object('exito', false, 'codigo', 'ERROR_INTERNO', 'mensaje', 'Error interno.',
                              'detalles', jsonb_build_object('sqlstate', sqlstate, 'detalle', v_msg));  -- SOLO log
end;
$fn$;


-- ---------- B) revertir ----------
create or replace function public.arre_revertir_traspaso(p_id_traspaso uuid, p_motivo text)
returns jsonb
language plpgsql
set search_path = public, pg_temp
set lock_timeout = '3s'
as $fn$
declare
  v_actor  uuid;                -- se asigna dentro del bloque (un `sub` que no sea UUID no debe escapar del manejador)
  v_motivo text := btrim(coalesce(p_motivo, ''));
  v_t      public.arre_traspasos_deposito%rowtype;
  v_d      record;
  v_max    numeric;
  v_codigo text;
  v_msg    text;
  v_det    text;
begin
  begin
    v_actor := auth.uid();
  exception when invalid_text_representation then
    v_actor := null;            -- `sub` que no es UUID => se trata como petición sin actor
  end;
  if v_actor is null then
    raise exception 'SIN_ACTOR' using errcode = 'SPH01', hint = 'auth.uid() es NULL.';
  end if;
  if not exists (select 1 from public."catUsers" where uid = v_actor) then
    raise exception 'ACTOR_INVALIDO' using errcode = 'SPH01',
      hint = 'Tu cuenta no tiene ficha de usuario en el sistema: pide que te den de alta.';
  end if;
  if p_id_traspaso is null then
    raise exception 'PARAMETRO_INVALIDO' using errcode = 'SPH01', hint = 'Falta el traspaso.';
  end if;
  if char_length(v_motivo) not between 5 and 400 then
    raise exception 'MOTIVO_INVALIDO' using errcode = 'SPH01', hint = 'El motivo debe tener entre 5 y 400 caracteres.';
  end if;

  select * into v_t from public.arre_traspasos_deposito where id = p_id_traspaso;       -- solo para conocer las partidas
  if not found then
    raise exception 'TRASPASO_NO_ENCONTRADO' using errcode = 'SPH01', hint = 'No existe ese traspaso.';
  end if;

  perform 1 from public."arrePdpDetalle" d                                              -- mismo orden que traspasar
   where d."idArrePdpDet" in (v_t."idDetOrigen", v_t."idDetDestino")
   order by d."idArrePdpDet" for update;
  select * into v_t from public.arre_traspasos_deposito where id = p_id_traspaso for update;
  if v_t.estado <> 'aplicado' then
    raise exception 'YA_REVERTIDO' using errcode = 'SPH01', hint = 'Ese traspaso ya fue revertido.';
  end if;

  -- D8: el destino ya emitió traspasos aplicados => revertir primero esos (orden inverso)
  if exists (select 1 from public.arre_traspasos_deposito x
              where x."idArrePdpOrigen" = v_t."idArrePdpDestino" and x.estado = 'aplicado') then
    raise exception 'DESTINO_YA_EMITIO' using errcode = 'SPH01', hint = 'El destino ya traspasó depósito a otro contrato.';
  end if;
  -- otra fila que dejó el destino en 0 (puso fecPago): revertir primero esa
  if not v_t."marcoPagada" and exists (select 1 from public.arre_traspasos_deposito x
              where x."idDetDestino" = v_t."idDetDestino" and x.estado = 'aplicado' and x."marcoPagada" and x.id <> v_t.id) then
    raise exception 'REVERTIR_ANTES_OTRO' using errcode = 'SPH01', hint = 'Hay otro traspaso al mismo destino que lo dejó en 0.';
  end if;

  select d.pm2, d."constM2", d."fecPago", d."uidPago" into v_d
    from public."arrePdpDetalle" d where d."idArrePdpDet" = v_t."idDetDestino";
  if not found then
    raise exception 'ESTADO_INCONSISTENTE' using errcode = 'SPH01', hint = 'La partida destino ya no existe.';
  end if;
  -- pagos reales aplicados (primero Desaplicar pago). "Pagada por traspaso" = fecPago = fecTraspaso, uidPago NULL.
  if exists (select 1 from public.arre_pagos ap where ap."idArrePdpDet" = v_t."idDetDestino" and ap.estado = 'aplicado')
     or (v_d."fecPago" is not null
         and not (v_t."marcoPagada" and v_d."fecPago" = v_t."fecTraspaso" and v_d."uidPago" is null)) then
    raise exception 'PAGO_APLICADO' using errcode = 'SPH01', hint = 'El depósito destino tiene un pago aplicado.';
  end if;
  -- cordura: pm2 + T no puede exceder el mayor pm2 que tuvo la partida antes de un traspaso
  select max("pm2Antes") into v_max from public.arre_traspasos_deposito where "idDetDestino" = v_t."idDetDestino";
  if v_d."constM2" is distinct from 1 or v_d.pm2 + v_t.monto > v_max then
    raise exception 'ESTADO_INCONSISTENTE' using errcode = 'SPH01', hint = 'La partida destino cambió después del traspaso.';
  end if;

  perform set_config('sph.traspaso_fn', 'on', true);    -- avisa al candado (G): lo que sigue es del traspaso
  update public."arrePdpDetalle"
     set pm2 = pm2 + v_t.monto,                                                         -- aditiva, nunca una foto
         "fecPago" = case when v_t."marcoPagada" then null else "fecPago" end,
         "cantidadAplicada" = case when v_t."marcoPagada" then 0 else "cantidadAplicada" end
   where "idArrePdpDet" = v_t."idDetDestino";
  update public.arre_traspasos_deposito
     set estado = 'revertido', "revertidoPor" = v_actor, "fecReversion" = now(), "motivoReversion" = v_motivo
   where id = v_t.id;

  perform set_config('sph.traspaso_fn', 'off', true);   -- ya no: el candado vuelve a vigilar el resto de la transacción
  return jsonb_build_object('exito', true, 'codigo', 'EXITO', 'mensaje', 'Traspaso revertido.',
           'detalles', jsonb_build_object('id', v_t.id, 'monto', v_t.monto, 'idDestino', v_t."idArrePdpDestino"));
exception
  when sqlstate 'SPH01' then
    get stacked diagnostics v_codigo = message_text, v_msg = pg_exception_hint, v_det = pg_exception_detail;
    return jsonb_build_object('exito', false, 'codigo', v_codigo, 'mensaje', v_msg,
                              'detalles', coalesce(nullif(v_det, '')::jsonb, '{}'::jsonb));
  when lock_not_available then
    return jsonb_build_object('exito', false, 'codigo', 'OCUPADO', 'mensaje', 'Otro usuario está modificando este depósito.');
  when deadlock_detected then
    return jsonb_build_object('exito', false, 'codigo', 'OCUPADO', 'mensaje', 'Otro usuario está modificando este depósito.');
  when others then
    get stacked diagnostics v_msg = message_text;
    return jsonb_build_object('exito', false, 'codigo', 'ERROR_INTERNO', 'mensaje', 'Error interno.',
                              'detalles', jsonb_build_object('sqlstate', sqlstate, 'detalle', v_msg));  -- SOLO log
end;
$fn$;


-- ---------- C) aplicar pago atómico ----------
create or replace function public.arre_aplicar_pago_atomico(
  p_idmov      text,
  p_lineas     jsonb,
  p_fec_pago   date,
  p_uid_pago   uuid,      -- agrupa las filas de arre_pagos (como hoy, lo genera la API)
  p_tolerancia numeric    -- ARRE_TOLERANCIA_PAGO (la API ya lo lee)
) returns jsonb
language plpgsql
set search_path = public, pg_temp
set lock_timeout = '3s'
as $fn$
declare
  v_actor     uuid;                       -- se asigna dentro del bloque (un `sub` que no sea UUID no debe escapar del manejador)
  v_ids       text[];
  v_n         integer;
  v_nd        integer;
  v_l         record;
  v_mov       record;
  v_saldo     numeric;
  v_total     numeric;
  v_rem       numeric;
  v_agotado   boolean;
  v_linea     text;
  v_codigo    text;
  v_msg       text;
  v_det       text;
begin
  begin
    v_actor := auth.uid();
  exception when invalid_text_representation then
    v_actor := null;            -- `sub` que no es UUID => se trata como petición sin actor
  end;
  if v_actor is null then
    raise exception 'SIN_ACTOR' using errcode = 'SPH01', hint = 'auth.uid() es NULL.';
  end if;
  if p_idmov is null or btrim(p_idmov) = '' or p_fec_pago is null or p_uid_pago is null
     or p_tolerancia is null or p_tolerancia < 0
     or p_lineas is null or jsonb_typeof(p_lineas) <> 'array'
     or jsonb_array_length(p_lineas) not between 1 and 500 then
    raise exception 'PARAMETRO_INVALIDO' using errcode = 'SPH01', hint = 'Movimiento, líneas, fecha, clave y tolerancia son obligatorios.';
  end if;
  select array_agg(l."idArrePdpDet" order by l."idArrePdpDet"), count(*), count(distinct l."idArrePdpDet")
    into v_ids, v_n, v_nd
    from jsonb_to_recordset(p_lineas) as l("idArrePdpDet" text, "cantidadEsperada" numeric, monto numeric);
  if v_n <> v_nd or exists (select 1 from jsonb_to_recordset(p_lineas) as l("idArrePdpDet" text, "cantidadEsperada" numeric, monto numeric)
                            where l."idArrePdpDet" is null or l."cantidadEsperada" is null or l.monto is null or l.monto < 0) then
    raise exception 'PARAMETRO_INVALIDO' using errcode = 'SPH01', hint = 'Líneas repetidas o incompletas.';
  end if;
  -- el monto de una línea (cantidad + IVA) no puede ser menor que el importe de la partida que se marca pagada completa.
  -- Margen de 1 centavo: la API redondea el monto a centavos (round(cantidad + iva, 2)) y, con IVA 0 (depósitos) y 3-4 decimales,
  -- ese redondeo puede dejarlo hasta 0.005 por debajo de la cantidad; con un margen menor se rechazarían pagos legítimos.
  select l."idArrePdpDet" into v_linea
    from jsonb_to_recordset(p_lineas) as l("idArrePdpDet" text, "cantidadEsperada" numeric, monto numeric)
   where l.monto < l."cantidadEsperada" - 0.01
   order by l."idArrePdpDet" limit 1;
  if v_linea is not null then
    raise exception 'MONTO_INSUFICIENTE' using errcode = 'SPH01', hint = 'El monto de una partida es menor a su importe.',
      detail = jsonb_build_object('idArrePdpDet', v_linea)::text;
  end if;

  -- 1) bloquear partidas (mismo orden que traspasar) y verificar que siguen igual
  perform 1 from public."arrePdpDetalle" d where d."idArrePdpDet" = any (v_ids) order by d."idArrePdpDet" for update;
  for v_l in
    select l."idArrePdpDet" as id, l."cantidadEsperada" as esperada, d."idArrePdpDet" as existe, d.cantidad, d."fecPago"
      from jsonb_to_recordset(p_lineas) as l("idArrePdpDet" text, "cantidadEsperada" numeric, monto numeric)
      left join public."arrePdpDetalle" d on d."idArrePdpDet" = l."idArrePdpDet"
     order by l."idArrePdpDet"
  loop
    if v_l.existe is null then
      raise exception 'PARTIDA_NO_ENCONTRADA' using errcode = 'SPH01', hint = 'Una partida no existe.';
    end if;
    if v_l."fecPago" is not null then
      raise exception 'PARTIDA_PAGADA' using errcode = 'SPH01', hint = 'Una partida ya estaba pagada.';
    end if;
    if abs(coalesce(v_l.cantidad, 0) - v_l.esperada) > 0.0001 then
      raise exception 'PARTIDA_CAMBIO' using errcode = 'SPH01', hint = 'Una partida cambió desde que se leyó.',
        detail = jsonb_build_object('idArrePdpDet', v_l.id)::text;
    end if;
  end loop;
  if exists (select 1 from public.arre_traspasos_deposito t
              where t.estado = 'aplicado' and t."idDetOrigen" = any (v_ids)) then      -- D6 a prueba de carreras
    raise exception 'DEPOSITO_TRASPASADO' using errcode = 'SPH01', hint = 'Un depósito de garantía seleccionado ya fue traspasado.';
  end if;

  -- 2) movimiento bancario: saldo bajo candado (corrige también dos pagos simultáneos al mismo depósito)
  select m.importe, m.aplicado into v_mov from public.movbancarios m where m.idmov = p_idmov for update;
  if not found then
    raise exception 'MOV_NO_ENCONTRADO' using errcode = 'SPH01', hint = 'El movimiento bancario no existe.';
  end if;
  if v_mov.aplicado then
    raise exception 'MOV_AGOTADO' using errcode = 'SPH01', hint = 'El depósito ya fue aplicado por completo.';
  end if;
  v_saldo := round(coalesce(v_mov.importe, 0)::numeric
                   - coalesce((select sum(ap.monto) from public.arre_pagos ap
                                where ap.idmov = p_idmov and ap.estado = 'aplicado'), 0)::numeric, 2);
  if v_saldo <= 0.005 then
    raise exception 'MOV_SIN_SALDO' using errcode = 'SPH01', hint = 'El depósito ya no tiene saldo disponible.';
  end if;
  select round(sum(l.monto), 2) into v_total
    from jsonb_to_recordset(p_lineas) as l("idArrePdpDet" text, "cantidadEsperada" numeric, monto numeric);
  if v_total <= 0.005 then
    raise exception 'SIN_MONTO' using errcode = 'SPH01', hint = 'Selecciona al menos una partida con monto.';
  end if;
  if v_total - v_saldo > p_tolerancia + 0.0001 then
    raise exception 'SALDO_INSUFICIENTE' using errcode = 'SPH01', hint = 'El total excede el saldo del depósito.',
      detail = jsonb_build_object('total', v_total, 'saldo', v_saldo, 'tolerancia', p_tolerancia)::text;
  end if;

  -- 3) escribir (todo o nada). El uidPago de la partida y el de arre_pagos son EL MISMO (p_uid_pago): se pueden cruzar las dos tablas.
  update public."arrePdpDetalle" d
     set "fecPago" = p_fec_pago, "uidPago" = p_uid_pago, "cantidadAplicada" = d.cantidad
   where d."idArrePdpDet" = any (v_ids) and d."fecPago" is null;
  get diagnostics v_n = row_count;
  if v_n <> cardinality(v_ids) then
    raise exception 'PARTIDA_CAMBIO' using errcode = 'SPH01', hint = 'No se pudieron marcar todas las partidas.';
  end if;
  insert into public.arre_pagos ("idArrePdpDet", "idArrePdp", "idArrendador", idmov, "uidPago", monto, "fecPago", uid, estado)
  select l."idArrePdpDet", d."idArrePdp", p."idArrendador", p_idmov, p_uid_pago, l.monto, p_fec_pago, v_actor::text, 'aplicado'
    from jsonb_to_recordset(p_lineas) as l("idArrePdpDet" text, "cantidadEsperada" numeric, monto numeric)
    join public."arrePdpDetalle" d on d."idArrePdpDet" = l."idArrePdpDet"
    left join public."arrePdp" p on p."idArrePdp" = d."idArrePdp";
  v_rem     := round(v_saldo - v_total, 2);
  v_agotado := v_rem <= p_tolerancia + 0.0001;
  update public.movbancarios set aplicado = v_agotado where idmov = p_idmov;

  return jsonb_build_object('exito', true, 'codigo', 'EXITO', 'mensaje', 'Pago aplicado.',
           'detalles', jsonb_build_object('importe', v_mov.importe, 'aplicado', v_total,
                         'saldoAFavor', case when v_agotado then 0 else v_rem end,
                         'agotado', v_agotado, 'partidas', cardinality(v_ids)));
exception
  when sqlstate 'SPH01' then
    get stacked diagnostics v_codigo = message_text, v_msg = pg_exception_hint, v_det = pg_exception_detail;
    return jsonb_build_object('exito', false, 'codigo', v_codigo, 'mensaje', v_msg,
                              'detalles', coalesce(nullif(v_det, '')::jsonb, '{}'::jsonb));
  when lock_not_available then
    return jsonb_build_object('exito', false, 'codigo', 'OCUPADO', 'mensaje', 'Otro usuario está aplicando pagos a estas partidas.');
  when deadlock_detected then
    return jsonb_build_object('exito', false, 'codigo', 'OCUPADO', 'mensaje', 'Otro usuario está modificando este depósito.');
  when unique_violation then          -- índice único parcial arre_pagos_partida_activa_idx
    return jsonb_build_object('exito', false, 'codigo', 'PARTIDA_CAMBIO', 'mensaje', 'Una partida ya tiene un pago activo.');
  when others then
    get stacked diagnostics v_msg = message_text;
    return jsonb_build_object('exito', false, 'codigo', 'ERROR_INTERNO', 'mensaje', 'Error interno.',
                              'detalles', jsonb_build_object('sqlstate', sqlstate, 'detalle', v_msg));  -- SOLO log
end;
$fn$;


-- ---------- F) Permisos de las funciones (sin cambio: create or replace conserva los EXECUTE; se reafirman) ----------
revoke all on function public.arre_traspasar_deposito(text, text[], date, text, boolean, uuid)  from public, anon, authenticated;
revoke all on function public.arre_revertir_traspaso(uuid, text)                                from public, anon, authenticated;
revoke all on function public.arre_aplicar_pago_atomico(text, jsonb, date, uuid, numeric)       from public, anon, authenticated;
grant execute on function public.arre_traspasar_deposito(text, text[], date, text, boolean, uuid) to service_role;
grant execute on function public.arre_revertir_traspaso(uuid, text)                                to service_role;
grant execute on function public.arre_aplicar_pago_atomico(text, jsonb, date, uuid, numeric)       to service_role;

-- ---------- G) Candado en BD: la partida de depósito con traspaso aplicado no se toca (D13) -----------------
-- SECURITY DEFINER (B1 del validador): el trigger debe poder LEER arre_traspasos_deposito aunque quien edita sea un rol sin permiso
-- sobre ella (p. ej. authenticated); solo lee, con search_path fijo.
create or replace function public.arre_guardia_deposito_traspasado()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_dep  boolean;   -- cambió algo que define el depósito (importe, moneda, estatus, concepto, ubicación) o se borra
  v_pago boolean;   -- cambió su pago (fecPago, uidPago, cantidadAplicada)
begin
  -- los cambios de las propias funciones del traspaso (traspasar/revertir) pasan: ellas encienden sph.traspaso_fn con set_config local y lo apagan al terminar
  if coalesce(current_setting('sph.traspaso_fn', true), '') = 'on' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if old."numPartida" is distinct from 0 then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    v_dep := true;  v_pago := false;
  else
    v_dep  := new.pm2 is distinct from old.pm2 or new."constM2" is distinct from old."constM2"
              or new.moneda is distinct from old.moneda or new.status is distinct from old.status
              or new.concepto is distinct from old.concepto or new."numPartida" is distinct from old."numPartida"
              or new."idArrePdp" is distinct from old."idArrePdp";
    v_pago := new."fecPago" is distinct from old."fecPago" or new."uidPago" is distinct from old."uidPago"
              or new."cantidadAplicada" is distinct from old."cantidadAplicada";
  end if;
  if not (v_dep or v_pago) then
    return new;
  end if;
  -- M1 del validador: el depósito de un ORIGEN ya traspasado tampoco puede cambiar su pago (desaplicarlo lo dejaría «sin pagar»
  -- y el destino con crédito sin respaldo). El destino sí: su complemento se paga y se desaplica de forma legítima.
  if v_dep and exists (select 1 from public.arre_traspasos_deposito t
                        where t.estado = 'aplicado'
                          and (t."idDetOrigen" = old."idArrePdpDet"
                               or (t."idArrePdpDestino" = old."idArrePdp" and t."idDetDestino" = old."idArrePdpDet"))) then
    raise exception 'TRASPASO_APLICADO' using errcode = 'SPH02',
      hint = 'Este depósito participa en un traspaso aplicado: revierte primero el traspaso.';
  end if;
  if v_pago and exists (select 1 from public.arre_traspasos_deposito t
                         where t.estado = 'aplicado' and t."idDetOrigen" = old."idArrePdpDet") then
    raise exception 'TRASPASO_APLICADO' using errcode = 'SPH02',
      hint = 'El depósito de este contrato ya se traspasó: no se puede cambiar su pago. Revierte primero el traspaso.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$fn$;
comment on function public.arre_guardia_deposito_traspasado() is
  'Candado D13: impide cambiar importe/moneda/estatus/concepto o borrar la partida de depósito con traspaso aplicado, y cambiar el pago de un origen ya traspasado. Las funciones del traspaso lo saltan con sph.traspaso_fn (set_config local).';

drop trigger if exists trg_arre_guardia_deposito on public."arrePdpDetalle";
create trigger trg_arre_guardia_deposito
  before update of pm2, "constM2", moneda, status, concepto, "numPartida", "idArrePdp", "fecPago", "uidPago", "cantidadAplicada"
         or delete
  on public."arrePdpDetalle"
  for each row execute function public.arre_guardia_deposito_traspasado();

revoke all on function public.arre_guardia_deposito_traspasado() from public, anon, authenticated;

-- ---------- H) Asistente de soporte: puede LEER los traspasos (solo SELECT; el rol ya está acotado a negocio) -----
grant select on public.arre_traspasos_deposito to v2_agente_ro;

-- ---------- Verificación posterior (solo lectura) ---------------------------------------------------------------
-- select tgname from pg_trigger where tgrelid = 'public."arrePdpDetalle"'::regclass and tgname = 'trg_arre_guardia_deposito';
-- select has_table_privilege('v2_agente_ro', 'public.arre_traspasos_deposito', 'select');   -- true
-- select md5(prosrc), proname from pg_proc where proname in ('arre_traspasar_deposito','arre_revertir_traspaso','arre_aplicar_pago_atomico');

-- ---------- Reversa (si hubiera que deshacer): reinstalar las 3 funciones de 2026-10-21 y
--   drop trigger trg_arre_guardia_deposito on public."arrePdpDetalle"; drop function public.arre_guardia_deposito_traspasado();
--   revoke select on public.arre_traspasos_deposito from v2_agente_ro;

