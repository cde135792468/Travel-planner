-- 僅供全新的 V2.2 隔離專案審核。若已有任何同名資料表，整筆交易會中止。
BEGIN;
CREATE TABLE public.workspace_sync(
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id),
  revision bigint NOT NULL CHECK (revision>0),
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.workspace_sync ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_sync FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.workspace_sync TO authenticated;
CREATE POLICY workspace_read ON public.workspace_sync FOR SELECT TO authenticated
  USING (owner_id=(SELECT auth.uid()));

-- 僅供隔離測試舊版單趟備份功能，不匯入任何既有旅程。
CREATE TABLE public.trips(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id),
  name text NOT NULL, data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trips FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.trips TO authenticated;
CREATE POLICY trips_read ON public.trips FOR SELECT TO authenticated
  USING (owner_id=(SELECT auth.uid()));
CREATE POLICY trips_create ON public.trips FOR INSERT TO authenticated
  WITH CHECK (owner_id=(SELECT auth.uid()));
CREATE FUNCTION public.workspace_compare_swap(p_owner uuid,p_expected bigint,p_data jsonb)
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
