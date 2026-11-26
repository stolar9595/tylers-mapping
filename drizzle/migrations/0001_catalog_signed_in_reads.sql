DROP POLICY "Catalog is publicly readable" ON public.catalog_datasets;
REVOKE SELECT ON public.catalog_datasets FROM anon;
CREATE POLICY "Signed-in users can view catalog" ON public.catalog_datasets FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);