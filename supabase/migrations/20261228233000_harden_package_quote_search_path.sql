-- Pin the search path for the package quote helper.
-- All referenced relations are schema-qualified in the function body.
alter function public.package_economics_quote(uuid) set search_path = '';
