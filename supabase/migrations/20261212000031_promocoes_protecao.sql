-- Protege promoções com vendas vinculadas contra exclusão

CREATE OR REPLACE FUNCTION public.proteger_promocao_com_vendas()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.sale_items WHERE promotion_id = OLD.id) THEN
    RAISE EXCEPTION 'Esta promoção tem vendas vinculadas. Pause em vez de excluir.';
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_promocao ON public.promotions;
CREATE TRIGGER trg_proteger_promocao
  BEFORE DELETE ON public.promotions
  FOR EACH ROW EXECUTE FUNCTION public.proteger_promocao_com_vendas();
