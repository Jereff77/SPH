-- Escrituración pasa de pdp (plan de pagos) a naves (Jereff, 2026-12-16; v2.88.0).
-- Aplicada en producción con la migración `naves_escrituracion` + los COMMENT de pdp (después).
ALTER TABLE public.naves
  ADD COLUMN IF NOT EXISTS "escriturada" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "fechaEscrituracion" date;

COMMENT ON COLUMN public.naves."escriturada" IS 'Estatus de escrituración de la nave: true = Escriturada, false = Pendiente (capturado en Ventas > Escrituras).';
COMMENT ON COLUMN public.naves."fechaEscrituracion" IS 'Fecha de escrituración de la nave (obligatoria si escriturada = true).';

-- Copia desde los planes activos. Se desactiva la auditoría solo durante la copia
-- para no inventar 95 eventos falsos en la línea de tiempo de las naves.
ALTER TABLE public.naves DISABLE TRIGGER trg_auditoria;

UPDATE public.naves n
   SET "escriturada" = p."escriturada",
       "fechaEscrituracion" = p."fechaEscrituracion"
  FROM public.pdp p
  JOIN public.propiedades pr ON pr."idPropiedad" = p."idPropiedad"
 WHERE pr."idNave" = n."idNave"
   AND p."status" = true
   AND p."esTicket" = false
   AND (p."escriturada" OR p."fechaEscrituracion" IS NOT NULL);

ALTER TABLE public.naves ENABLE TRIGGER trg_auditoria;

ALTER TABLE public.naves
  ADD CONSTRAINT naves_escriturada_requiere_fecha
  CHECK (NOT "escriturada" OR "fechaEscrituracion" IS NOT NULL);

-- Las columnas del plan quedan congeladas y marcadas como obsoletas (no se borran: tablero #89).
COMMENT ON COLUMN public.pdp."escriturada" IS 'OBSOLETA desde 2026-12-16 (v2.88.0): el estatus de escrituración vive en naves.escriturada. Valores congelados; no leer ni escribir.';
COMMENT ON COLUMN public.pdp."fechaEscrituracion" IS 'OBSOLETA desde 2026-12-16 (v2.88.0): la fecha de escrituración vive en naves.fechaEscrituracion. Valores congelados; no leer ni escribir.';
