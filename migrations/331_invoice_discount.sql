-- Invoice-level discount for B2B invoices. Draft/issue totals apply the discount
-- before VAT. MILLE LABS 2026-004 is restored to list prices with 5 % discount
-- so the invoice preview shows the Rabatt row.

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS discount_type text NOT NULL DEFAULT 'percentage',
  ADD COLUMN IF NOT EXISTS discount_value numeric NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_discount_type_check'
  ) THEN
    ALTER TABLE invoices
      ADD CONSTRAINT invoices_discount_type_check
      CHECK (discount_type IN ('percentage', 'amount'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_discount_value_check'
  ) THEN
    ALTER TABLE invoices
      ADD CONSTRAINT invoices_discount_value_check
      CHECK (discount_value >= 0);
  END IF;
END $$;

COMMENT ON COLUMN invoices.discount_type IS 'percentage or amount (SEK). Applied after line totals, before VAT.';
COMMENT ON COLUMN invoices.discount_value IS 'Invoice discount. Percentage 0–100, or SEK amount when discount_type = amount.';

CREATE OR REPLACE FUNCTION invoice_discount_ore(
  p_subtotal_ore bigint,
  p_discount_type text,
  p_discount_value numeric
)
RETURNS bigint
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_discount bigint;
BEGIN
  IF p_subtotal_ore IS NULL OR p_subtotal_ore <= 0 THEN
    RETURN 0;
  END IF;
  IF p_discount_value IS NULL OR p_discount_value <= 0 THEN
    RETURN 0;
  END IF;
  IF p_discount_type = 'amount' THEN
    v_discount := ROUND(p_discount_value * 100)::bigint;
  ELSE
    v_discount := ROUND(p_subtotal_ore::numeric * p_discount_value / 100.0)::bigint;
  END IF;
  IF v_discount < 0 THEN
    RETURN 0;
  END IF;
  IF v_discount > p_subtotal_ore THEN
    RETURN p_subtotal_ore;
  END IF;
  RETURN v_discount;
END;
$$;

REVOKE ALL ON FUNCTION invoice_discount_ore(bigint, text, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION invoice_discount_ore(bigint, text, numeric) TO service_role, authenticated;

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
  v_lines_subtotal bigint;
  v_vat_full bigint;
  v_discount bigint;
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
  INTO v_lines_subtotal, v_vat_full
  FROM invoice_lines
  WHERE invoice_id = p_invoice_id;

  v_discount := invoice_discount_ore(
    v_lines_subtotal,
    COALESCE(v_inv.discount_type, 'percentage'),
    COALESCE(v_inv.discount_value, 0)
  );
  v_subtotal := GREATEST(0, v_lines_subtotal - v_discount);
  IF v_lines_subtotal > 0 AND v_discount > 0 THEN
    v_vat := ROUND(v_vat_full::numeric * v_subtotal / v_lines_subtotal)::bigint;
  ELSE
    v_vat := v_vat_full;
  END IF;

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

CREATE OR REPLACE FUNCTION replace_invoice_draft_lines(p_invoice_id uuid, p_lines jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := coalesce(auth.role(), auth.jwt() ->> 'role', '');
  v_status text;
  v_number text;
  v_line jsonb;
  v_index int := 0;
  v_qty numeric;
  v_unit bigint;
  v_rate numeric;
  v_total bigint;
  v_wine uuid;
  v_description text;
  v_vintage text;
  v_subtotal bigint;
  v_vat bigint;
  v_lines_subtotal bigint;
  v_vat_full bigint;
  v_discount bigint;
  v_discount_type text;
  v_discount_value numeric;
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

  IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' OR jsonb_array_length(p_lines) < 1 THEN
    RAISE EXCEPTION 'Fakturan behöver minst en rad';
  END IF;

  SELECT status, invoice_number, discount_type, discount_value
  INTO v_status, v_number, v_discount_type, v_discount_value
  FROM invoices
  WHERE id = p_invoice_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fakturan hittades inte';
  END IF;
  IF v_status <> 'draft' THEN
    RAISE EXCEPTION 'Faktura % är % och kan inte ändras',
      COALESCE(v_number, p_invoice_id::text),
      invoice_status_sv(v_status);
  END IF;

  DELETE FROM invoice_lines WHERE invoice_id = p_invoice_id;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p_lines)
  LOOP
    v_index := v_index + 1;
    IF jsonb_typeof(v_line) <> 'object' THEN
      RAISE EXCEPTION 'Fakturarad % är ogiltig', v_index;
    END IF;

    v_description := btrim(COALESCE(v_line->>'description', ''));
    IF v_description = '' THEN
      RAISE EXCEPTION 'Fakturarad % saknar beskrivning', v_index;
    END IF;

    BEGIN
      v_qty := (v_line->>'quantity')::numeric;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Fakturarad % har ogiltigt antal', v_index;
    END;
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Fakturarad % har ogiltigt antal', v_index;
    END IF;

    BEGIN
      v_unit := (v_line->>'unit_price_ore')::bigint;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Fakturarad % saknar à-pris', v_index;
    END;
    IF v_unit IS NULL OR v_unit < 0 THEN
      RAISE EXCEPTION 'Fakturarad % saknar à-pris', v_index;
    END IF;

    BEGIN
      v_rate := COALESCE((v_line->>'vat_rate')::numeric, 25);
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Fakturarad % har ogiltig momssats', v_index;
    END;
    IF v_rate < 0 OR v_rate > 100 THEN
      RAISE EXCEPTION 'Fakturarad % har ogiltig momssats', v_index;
    END IF;

    BEGIN
      v_wine := NULLIF(btrim(COALESCE(v_line->>'wine_id', '')), '')::uuid;
    EXCEPTION WHEN others THEN
      RAISE EXCEPTION 'Fakturarad % har ogiltigt vin-id', v_index;
    END;

    v_vintage := NULLIF(btrim(COALESCE(v_line->>'vintage', '')), '');
    v_total := ROUND(v_qty * v_unit)::bigint;

    INSERT INTO invoice_lines (
      invoice_id,
      position,
      wine_id,
      description,
      vintage,
      quantity,
      unit_price_ore,
      vat_rate,
      line_total_ore
    ) VALUES (
      p_invoice_id,
      v_index,
      v_wine,
      v_description,
      v_vintage,
      v_qty,
      v_unit,
      v_rate,
      v_total
    );
  END LOOP;

  SELECT
    COALESCE(SUM(line_total_ore), 0)::bigint,
    COALESCE(SUM(ROUND(line_total_ore::numeric * vat_rate / 100)), 0)::bigint
  INTO v_lines_subtotal, v_vat_full
  FROM invoice_lines
  WHERE invoice_id = p_invoice_id;

  v_discount := invoice_discount_ore(
    v_lines_subtotal,
    COALESCE(v_discount_type, 'percentage'),
    COALESCE(v_discount_value, 0)
  );
  v_subtotal := GREATEST(0, v_lines_subtotal - v_discount);
  IF v_lines_subtotal > 0 AND v_discount > 0 THEN
    v_vat := ROUND(v_vat_full::numeric * v_subtotal / v_lines_subtotal)::bigint;
  ELSE
    v_vat := v_vat_full;
  END IF;

  UPDATE invoices
  SET
    subtotal_ore = v_subtotal,
    vat_ore = v_vat,
    total_ore = v_subtotal + v_vat,
    updated_at = now()
  WHERE id = p_invoice_id;

  RETURN (SELECT to_jsonb(i) FROM invoices i WHERE i.id = p_invoice_id);
END;
$$;

COMMENT ON FUNCTION replace_invoice_draft_lines(uuid, jsonb) IS
  'Replaces draft invoice lines and recomputes öre totals in one transaction.';

REVOKE ALL ON FUNCTION replace_invoice_draft_lines(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION replace_invoice_draft_lines(uuid, jsonb) TO service_role, authenticated;


-- Restore list prices on MILLE LABS 2026-004 and record the 5 % invoice discount.
-- Invoice header totals stay as issued (already after discount).
-- Idempotent: skip if discount_value is already set (re-apply must not inflate list prices).
-- Temporarily disable issued-invoice mutation guards for this one-time data fix.
DO $$
DECLARE
  v_discount numeric;
BEGIN
  SELECT discount_value INTO v_discount
  FROM invoices
  WHERE id = '24b85bbe-7e33-4c7c-95f9-abb32e4c3b1d';

  IF v_discount IS NULL OR v_discount > 0 THEN
    RETURN;
  END IF;

  ALTER TABLE invoice_lines DISABLE TRIGGER invoice_lines_guard_issued;
  ALTER TABLE invoices DISABLE TRIGGER invoices_guard_mutation;

  UPDATE invoice_lines AS l
  SET
    unit_price_ore = v.list_ore,
    line_total_ore = ROUND(l.quantity * v.list_ore)::bigint
  FROM (
    SELECT id, ROUND(unit_price_ore / 0.95)::bigint AS list_ore
    FROM invoice_lines
    WHERE invoice_id = '24b85bbe-7e33-4c7c-95f9-abb32e4c3b1d'
  ) AS v
  WHERE l.id = v.id
    AND l.invoice_id = '24b85bbe-7e33-4c7c-95f9-abb32e4c3b1d';

  UPDATE invoices
  SET
    discount_type = 'percentage',
    discount_value = 5,
    notes = COALESCE(NULLIF(BTRIM(notes), ''), 'Priserna inkluderar 5 % rabatt.')
  WHERE id = '24b85bbe-7e33-4c7c-95f9-abb32e4c3b1d';

  ALTER TABLE invoice_lines ENABLE TRIGGER invoice_lines_guard_issued;
  ALTER TABLE invoices ENABLE TRIGGER invoices_guard_mutation;
END $$;
