-- issue_invoice order, after the app has rebuilt the linked order from the draft:
--   1. assign YYYY-NNN and copy it onto dirty_wine_orders.order_id
--   2. allocate pallet stock and split lines
--   3. set status issued
-- A stock shortage still raises before the number is consumed. INV-5488 and
-- INV-6213 keep their order_id. Paid and invoice_sends do not rebuild the order.

CREATE OR REPLACE FUNCTION issue_invoice(p_invoice_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text := coalesce(auth.role(), auth.jwt() ->> 'role', '');
  v_inv invoices%ROWTYPE;
  v_today date;
  v_year int;
  v_n int;
  v_line_count int;
  v_subtotal bigint;
  v_vat bigint;
  v_recipient invoice_recipients%ROWTYPE;
  v_contact invoice_recipient_contacts%ROWTYPE;
  v_sender invoice_sender_defaults%ROWTYPE;
  v_has_contact boolean := false;
  v_has_sender boolean := false;
  v_line invoice_lines%ROWTYPE;
  v_item record;
  v_need int;
  v_exempt int;
  v_take int;
  v_seq int := 0;
  v_shortages text[] := ARRAY[]::text[];
  v_wine_name text;
  v_chunk_count int;
  v_first boolean;
  v_line_id uuid;
  v_new_line_id uuid;
  v_base_pos int;
  v_offset int;
  v_chunk record;
  v_exempt_left int;
  v_line_qty int;
BEGIN
  IF v_role IS DISTINCT FROM 'service_role' THEN
    IF NOT EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND (profiles.role = 'admin' OR (profiles.roles IS NOT NULL AND 'admin' = ANY(profiles.roles)))
    ) THEN
      RAISE EXCEPTION 'Admin access required';
    END IF;
  END IF;

  SELECT * INTO v_inv FROM invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fakturan hittades inte';
  END IF;
  IF v_inv.status <> 'draft' THEN
    RAISE EXCEPTION 'Faktura % är % och kan inte ändras',
      COALESCE(v_inv.invoice_number, v_inv.id::text),
      invoice_status_sv(v_inv.status);
  END IF;

  SELECT COUNT(*)::int INTO v_line_count FROM invoice_lines WHERE invoice_id = p_invoice_id;
  IF v_line_count < 1 THEN
    RAISE EXCEPTION 'Fakturan saknar rader och kan inte utfärdas';
  END IF;

  PERFORM i.id
  FROM b2b_pallet_shipment_items i
  JOIN b2b_pallet_shipments s ON s.id = i.shipment_id
  WHERE s.is_active = true
    AND i.wine_id IN (
      SELECT wine_id FROM invoice_lines
      WHERE invoice_id = p_invoice_id AND wine_id IS NOT NULL
    )
  ORDER BY i.id
  FOR UPDATE OF i;

  DROP TABLE IF EXISTS b2b_issue_items;
  CREATE TEMP TABLE b2b_issue_items ON COMMIT DROP AS
  SELECT
    i.id,
    i.wine_id,
    GREATEST(0, i.quantity - i.quantity_sold) AS avail,
    COALESCE(NULLIF(btrim(i.vintage), ''), NULLIF(btrim(w.vintage), '')) AS vintage,
    w.wine_name,
    pr.name AS producer_name,
    s.delivered_at,
    s.shipped_at
  FROM b2b_pallet_shipment_items i
  JOIN b2b_pallet_shipments s ON s.id = i.shipment_id
  JOIN wines w ON w.id = i.wine_id
  LEFT JOIN producers pr ON pr.id = w.producer_id
  WHERE s.is_active = true
    AND i.quantity > i.quantity_sold
    AND i.wine_id IN (
      SELECT wine_id FROM invoice_lines
      WHERE invoice_id = p_invoice_id AND wine_id IS NOT NULL
    );

  DROP TABLE IF EXISTS b2b_issue_plan;
  CREATE TEMP TABLE b2b_issue_plan (
    line_id uuid,
    wine_id uuid,
    pallet_item_id uuid,
    quantity int,
    vintage text,
    wine_name text,
    producer_name text,
    seq int,
    unit_price_ore bigint,
    vat_rate numeric,
    base_position int,
    exempt_qty int
  ) ON COMMIT DROP;

  FOR v_line IN
    SELECT * FROM invoice_lines
    WHERE invoice_id = p_invoice_id AND wine_id IS NOT NULL
    ORDER BY position, id
  LOOP
    IF v_line.quantity <> trunc(v_line.quantity) THEN
      RAISE EXCEPTION 'Fakturaraden för % har ett antal som inte är hela flaskor', v_line.description;
    END IF;

    SELECT wine_name INTO v_wine_name FROM wines WHERE id = v_line.wine_id;
    SELECT quantity INTO v_exempt
    FROM b2b_invoice_stock_exemptions
    WHERE invoice_id = p_invoice_id AND wine_id = v_line.wine_id;
    v_exempt := LEAST(COALESCE(v_exempt, 0), v_line.quantity::int);
    v_need := v_line.quantity::int - v_exempt;

    WHILE v_need > 0 LOOP
      SELECT * INTO v_item
      FROM b2b_issue_items
      WHERE wine_id = v_line.wine_id AND avail > 0
      ORDER BY delivered_at ASC NULLS LAST, shipped_at ASC NULLS LAST, id
      LIMIT 1;
      EXIT WHEN NOT FOUND;
      v_take := LEAST(v_need, v_item.avail);
      v_seq := v_seq + 1;
      INSERT INTO b2b_issue_plan (
        line_id, wine_id, pallet_item_id, quantity, vintage, wine_name,
        producer_name, seq, unit_price_ore, vat_rate, base_position, exempt_qty
      ) VALUES (
        v_line.id, v_line.wine_id, v_item.id, v_take, v_item.vintage, v_item.wine_name,
        v_item.producer_name, v_seq, v_line.unit_price_ore, v_line.vat_rate,
        v_line.position, v_exempt
      );
      UPDATE b2b_issue_items SET avail = avail - v_take WHERE id = v_item.id;
      v_need := v_need - v_take;
    END LOOP;

    IF v_need > 0 THEN
      v_shortages := v_shortages || format(
        '%s saknar %s flaskor',
        COALESCE(v_wine_name, v_line.description),
        v_need
      );
    END IF;
  END LOOP;

  IF cardinality(v_shortages) > 0 THEN
    RAISE EXCEPTION 'Otillräckligt B2B-lager: %', array_to_string(v_shortages, ', ');
  END IF;

  v_today := (now() AT TIME ZONE 'Europe/Stockholm')::date;
  v_year := EXTRACT(YEAR FROM v_today)::int;

  INSERT INTO invoice_number_counters (year, last_number)
  VALUES (v_year, 0)
  ON CONFLICT (year) DO NOTHING;

  SELECT last_number INTO v_n
  FROM invoice_number_counters
  WHERE year = v_year
  FOR UPDATE;

  v_n := v_n + 1;

  UPDATE invoice_number_counters
  SET last_number = v_n
  WHERE year = v_year;

  UPDATE dirty_wine_orders
  SET order_id = v_year::text || '-' || lpad(v_n::text, 3, '0')
  WHERE invoice_id = p_invoice_id
    AND order_id NOT IN ('INV-5488', 'INV-6213');

  UPDATE b2b_pallet_shipment_items i
  SET quantity_sold = i.quantity_sold + a.qty
  FROM (
    SELECT pallet_item_id, SUM(quantity)::int AS qty
    FROM b2b_issue_plan
    GROUP BY pallet_item_id
  ) a
  WHERE i.id = a.pallet_item_id;

  UPDATE invoice_lines
  SET position = position * 10
  WHERE invoice_id = p_invoice_id;

  FOR v_line_id, v_base_pos, v_exempt_left IN
    SELECT DISTINCT line_id, base_position, exempt_qty
    FROM b2b_issue_plan
  LOOP
    SELECT COUNT(*)::int INTO v_chunk_count
    FROM b2b_issue_plan WHERE line_id = v_line_id;
    v_first := true;
    v_offset := 0;
    FOR v_chunk IN
      SELECT * FROM b2b_issue_plan WHERE line_id = v_line_id ORDER BY seq
    LOOP
      IF v_first THEN
        v_line_qty := v_chunk.quantity + v_exempt_left;
        UPDATE invoice_lines
        SET
          quantity = v_line_qty,
          vintage = v_chunk.vintage,
          description = format_b2b_line_description(v_chunk.wine_name, v_chunk.vintage, v_chunk.producer_name),
          line_total_ore = ROUND(v_line_qty * unit_price_ore)::bigint,
          position = v_base_pos * 10
        WHERE id = v_line_id;
        INSERT INTO b2b_invoice_stock_allocations (
          invoice_id, invoice_line_id, wine_id, pallet_item_id, quantity, vintage
        ) VALUES (
          p_invoice_id, v_line_id, v_chunk.wine_id, v_chunk.pallet_item_id, v_chunk.quantity, v_chunk.vintage
        );
        v_first := false;
      ELSE
        v_offset := v_offset + 1;
        INSERT INTO invoice_lines (
          invoice_id, position, wine_id, description, vintage, quantity,
          unit_price_ore, vat_rate, line_total_ore
        ) VALUES (
          p_invoice_id,
          v_base_pos * 10 + v_offset,
          v_chunk.wine_id,
          format_b2b_line_description(v_chunk.wine_name, v_chunk.vintage, v_chunk.producer_name),
          v_chunk.vintage,
          v_chunk.quantity,
          v_chunk.unit_price_ore,
          v_chunk.vat_rate,
          ROUND(v_chunk.quantity * v_chunk.unit_price_ore)::bigint
        )
        RETURNING id INTO v_new_line_id;
        INSERT INTO b2b_invoice_stock_allocations (
          invoice_id, invoice_line_id, wine_id, pallet_item_id, quantity, vintage
        ) VALUES (
          p_invoice_id, v_new_line_id, v_chunk.wine_id, v_chunk.pallet_item_id,
          v_chunk.quantity, v_chunk.vintage
        );
      END IF;
    END LOOP;
  END LOOP;

  WITH ranked AS (
    SELECT id, row_number() OVER (ORDER BY position, id) AS n
    FROM invoice_lines
    WHERE invoice_id = p_invoice_id
  )
  UPDATE invoice_lines l
  SET position = ranked.n
  FROM ranked
  WHERE l.id = ranked.id;

  UPDATE invoice_lines
  SET line_total_ore = ROUND(quantity * unit_price_ore)::bigint
  WHERE invoice_id = p_invoice_id;

  SELECT
    COALESCE(SUM(line_total_ore), 0)::bigint,
    COALESCE(SUM(ROUND(line_total_ore::numeric * vat_rate / 100)), 0)::bigint
  INTO v_subtotal, v_vat
  FROM invoice_lines
  WHERE invoice_id = p_invoice_id;

  SELECT * INTO v_recipient FROM invoice_recipients WHERE id = v_inv.recipient_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fakturamottagaren hittades inte';
  END IF;

  SELECT * INTO v_contact
  FROM invoice_recipient_contacts
  WHERE recipient_id = v_inv.recipient_id AND is_primary = true
  LIMIT 1;
  v_has_contact := FOUND;

  SELECT * INTO v_sender
  FROM invoice_sender_defaults
  WHERE id = '00000000-0000-0000-0000-000000000001'::uuid;
  v_has_sender := FOUND;
  IF NOT v_has_sender THEN
    RAISE EXCEPTION 'Avsändaruppgifter saknas';
  END IF;

  UPDATE invoices
  SET
    invoice_number = v_year::text || '-' || lpad(v_n::text, 3, '0'),
    status = 'issued',
    invoice_date = v_today,
    due_date = v_today + v_inv.payment_terms_days,
    issued_at = now(),
    updated_at = now(),
    subtotal_ore = v_subtotal,
    vat_ore = v_vat,
    total_ore = v_subtotal + v_vat,
    recipient_snapshot = jsonb_build_object(
      'company_name', COALESCE(v_recipient.company_name, ''),
      'org_number', COALESCE(v_recipient.org_number, ''),
      'address', COALESCE(v_recipient.address, ''),
      'postal_code', COALESCE(v_recipient.postal_code, ''),
      'city', COALESCE(v_recipient.city, ''),
      'email', COALESCE(v_recipient.email, ''),
      'primary_contact', CASE
        WHEN v_has_contact THEN jsonb_build_object(
          'name', v_contact.name,
          'email', v_contact.email,
          'phone', v_contact.phone,
          'title', v_contact.title
        )
        ELSE NULL
      END
    ),
    sender_snapshot = jsonb_build_object(
      'company_name', COALESCE(v_sender.company_name, ''),
      'company_logo', COALESCE(v_sender.company_logo, ''),
      'company_details', COALESCE(v_sender.company_details, ''),
      'org_number', COALESCE(v_sender.org_number, ''),
      'vat_number', COALESCE(v_sender.vat_number, ''),
      'excise_number', COALESCE(v_sender.excise_number, ''),
      'from_name', COALESCE(v_sender.from_name, ''),
      'from_email', COALESCE(v_sender.from_email, ''),
      'from_address', COALESCE(v_sender.from_address, ''),
      'from_postal_code', COALESCE(v_sender.from_postal_code, ''),
      'from_city', COALESCE(v_sender.from_city, ''),
      'from_country', COALESCE(v_sender.from_country, ''),
      'clearing_number', COALESCE(v_sender.clearing_number, ''),
      'account_number', COALESCE(v_sender.account_number, ''),
      'payment_terms', COALESCE(v_sender.payment_terms, ''),
      'default_footer', COALESCE(v_sender.default_footer, '')
    )
  WHERE id = p_invoice_id
  RETURNING * INTO v_inv;

  RETURN to_jsonb(v_inv);
END;
$$;

COMMENT ON FUNCTION issue_invoice(uuid) IS
  'Assigns YYYY-NNN and copies it to the linked order, then allocates B2B pallet stock FIFO and sets status issued. Fails without consuming a number when stock is short. The app rebuilds order lines before this call and refreshes them after the pallet split. Paid and sends do not rebuild the order.';

REVOKE ALL ON FUNCTION issue_invoice(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION issue_invoice(uuid) TO service_role;
