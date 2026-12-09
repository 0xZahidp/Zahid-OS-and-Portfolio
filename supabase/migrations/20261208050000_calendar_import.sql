BEGIN;
CREATE TABLE calendar_private.import_items (
  owner_id uuid NOT NULL,
  source text NOT NULL CHECK (length(source) BETWEEN 1 AND 120),
  external_id text NOT NULL CHECK (length(external_id) BETWEEN 1 AND 255),
  event_id uuid NOT NULL,
  PRIMARY KEY (owner_id, source, external_id),
  FOREIGN KEY (owner_id, event_id) REFERENCES calendar_private.events (owner_id, id)
);
ALTER TABLE calendar_private.import_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON calendar_private.import_items FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON calendar_private.import_items TO service_role;

CREATE FUNCTION public.calendar_import_events(p_owner uuid, p_request uuid, p_revision bigint,
  p_source text, p_rows jsonb)
RETURNS bigint LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE
  current_revision bigint;
  receipt calendar_private.command_receipts%ROWTYPE;
  command jsonb := jsonb_build_object('type', 'import', 'source', p_source, 'rows', p_rows);
  item jsonb;
  external_id text;
  item_id uuid;
BEGIN
  IF p_request IS NULL OR p_revision IS NULL OR p_source IS NULL OR length(btrim(p_source)) NOT BETWEEN 1 AND 120
    OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 150
  THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid calendar import'; END IF;
  INSERT INTO calendar_private.workspaces (owner_id) VALUES (p_owner) ON CONFLICT DO NOTHING;
  SELECT revision INTO STRICT current_revision FROM calendar_private.workspaces WHERE owner_id = p_owner FOR UPDATE;
  SELECT * INTO receipt FROM calendar_private.command_receipts WHERE owner_id = p_owner AND request_id = p_request;
  IF FOUND THEN
    IF receipt.command <> command THEN RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar request already used'; END IF;
    RETURN receipt.revision;
  END IF;
  IF p_revision <> current_revision THEN RAISE EXCEPTION USING ERRCODE = '40001', MESSAGE = 'Calendar changed'; END IF;
  IF EXISTS (SELECT FROM jsonb_array_elements(p_rows) AS entry(row) GROUP BY row ->> 'externalId' HAVING count(*) > 1)
  THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Duplicate source IDs'; END IF;
  FOR item IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
    external_id := item ->> 'externalId';
    IF external_id IS NULL OR length(btrim(external_id)) NOT BETWEEN 1 AND 255 OR
       item ->> 'start_date' IS NOT NULL AND item ->> 'start_date' !~ '^\d{4}-\d{2}-\d{2}$'
    THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid imported event'; END IF;
    SELECT event_id INTO item_id FROM calendar_private.import_items m
      WHERE m.owner_id = p_owner AND m.source = p_source AND m.external_id = item ->> 'externalId';
    item_id := coalesce(item_id, gen_random_uuid());
    current_revision := public.calendar_write_event(p_owner, gen_random_uuid(), current_revision,
      (item - 'externalId') || jsonb_build_object('id', item_id));
    INSERT INTO calendar_private.import_items VALUES (p_owner, p_source, external_id, item_id)
      ON CONFLICT DO NOTHING;
  END LOOP;
  INSERT INTO calendar_private.command_receipts VALUES (p_owner, p_request, command, current_revision);
  RETURN current_revision;
END;
$$;
REVOKE ALL ON FUNCTION public.calendar_import_events(uuid,uuid,bigint,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_import_events(uuid,uuid,bigint,text,jsonb) TO service_role;
COMMIT;
