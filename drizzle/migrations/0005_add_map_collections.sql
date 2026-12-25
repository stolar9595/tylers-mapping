ALTER TABLE public.map_sessions ADD COLUMN collection text;
ALTER TABLE public.map_sessions ADD CONSTRAINT map_sessions_collection_length CHECK (collection IS NULL OR char_length(collection) BETWEEN 1 AND 60);
CREATE INDEX map_sessions_user_collection_idx ON public.map_sessions (user_id, collection);