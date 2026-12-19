-- 僅供審核，需另行確認才可於正式專案執行。須由受信任的表格擁有者執行。
BEGIN;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
-- 固定函式內容，避免對尚未審核的函式授予擁有者權限。
CREATE OR REPLACE FUNCTION public.workspace_compare_swap(p_owner uuid,p_expected bigint,p_data jsonb)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v bigint;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_owner THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE='42501';
  END IF;
  IF p_expected=0 THEN
    INSERT INTO public.workspace_sync(owner_id,revision,data)
      VALUES(p_owner,1,p_data) ON CONFLICT(owner_id) DO NOTHING RETURNING revision INTO v;
  ELSE
    UPDATE public.workspace_sync SET revision=revision+1,data=p_data,updated_at=now()
      WHERE owner_id=p_owner AND revision=p_expected RETURNING revision INTO v;
  END IF;
  RETURN v;
END;
$$;
REVOKE ALL ON FUNCTION public.workspace_compare_swap(uuid,bigint,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.workspace_compare_swap(uuid,bigint,jsonb) TO authenticated;
REVOKE ALL ON public.workspace_sync FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.workspace_sync TO authenticated;
COMMIT;
