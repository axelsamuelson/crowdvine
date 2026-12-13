-- Payment columns and send log for B2B invoices.
-- invoices.status stays draft | issued | paid | void.
-- A recorded amount below total_ore keeps status issued (partial).
-- dirty_wine_orders.status mirrors the invoice: Utkast, Utfärdad, Betald, Förfallen, Makulerad.
-- email_sends stays the B2C reservation claim log. Invoice mail is invoice_sends.

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS paid_at date,
  ADD COLUMN IF NOT EXISTS paid_amount_ore bigint,
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS payment_note text;

ALTER TABLE invoices
  DROP CONSTRAINT IF EXISTS invoices_paid_amount_nonnegative;
ALTER TABLE invoices
  ADD CONSTRAINT invoices_paid_amount_nonnegative
  CHECK (paid_amount_ore IS NULL OR paid_amount_ore >= 0);

ALTER TABLE invoices
  DROP CONSTRAINT IF EXISTS invoices_paid_status_requires_amount;
ALTER TABLE invoices
  ADD CONSTRAINT invoices_paid_status_requires_amount
  CHECK (
    status <> 'paid'
    OR (
      paid_at IS NOT NULL
      AND paid_amount_ore IS NOT NULL
      AND paid_amount_ore >= COALESCE(total_ore, 0)
    )
  );

ALTER TABLE invoices
  DROP CONSTRAINT IF EXISTS invoices_partial_payment_stays_issued;
ALTER TABLE invoices
  ADD CONSTRAINT invoices_partial_payment_stays_issued
  CHECK (
    paid_amount_ore IS NULL
    OR status IN ('paid', 'void')
    OR (status = 'issued' AND paid_amount_ore < COALESCE(total_ore, 0))
  );

COMMENT ON COLUMN invoices.paid_at IS
  'Calendar date the recorded payment was made. Null when nothing is recorded.';
COMMENT ON COLUMN invoices.paid_amount_ore IS
  'Amount recorded as paid, in öre, incl. VAT. Below total_ore keeps status issued.';
COMMENT ON COLUMN invoices.payment_reference IS
  'Optional reference from the payer. The invoice number itself is printed on the PDF.';
COMMENT ON COLUMN invoices.payment_note IS
  'Optional internal note about the payment.';

CREATE OR REPLACE FUNCTION invoice_order_status_label(
  p_status text,
  p_due_date date,
  p_today date
) RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_status = 'draft' THEN 'Utkast'
    WHEN p_status = 'void' THEN 'Makulerad'
    WHEN p_status = 'paid' THEN 'Betald'
    WHEN p_status = 'issued' AND p_due_date IS NOT NULL AND p_due_date < p_today THEN 'Förfallen'
    WHEN p_status = 'issued' THEN 'Utfärdad'
    ELSE 'Utfärdad'
  END;
$$;

COMMENT ON FUNCTION invoice_order_status_label(text, date, date) IS
  'Order status mirrored from an invoice. Förfallen is issued and due_date before today. Partial payment stays issued.';

REVOKE ALL ON FUNCTION invoice_order_status_label(text, date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION invoice_order_status_label(text, date, date) TO service_role;

CREATE OR REPLACE FUNCTION assert_invoice_payment_state(
  p_status text,
  p_total_ore bigint,
  p_paid_at date,
  p_paid_amount_ore bigint
) RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_status IN ('draft', 'void') THEN
    RETURN;
  END IF;

  IF p_paid_amount_ore IS NULL THEN
    IF p_paid_at IS NOT NULL THEN
      RAISE EXCEPTION 'Betalningsdatum kräver ett belopp';
    END IF;
    IF p_status = 'paid' THEN
      RAISE EXCEPTION 'En betald faktura behöver ett belopp';
    END IF;
    RETURN;
  END IF;

  IF p_paid_amount_ore < 0 THEN
    RAISE EXCEPTION 'Betalt belopp kan inte vara negativt';
  END IF;

  IF p_paid_at IS NULL THEN
    RAISE EXCEPTION 'Betalning kräver ett datum';
  END IF;

  IF p_paid_amount_ore >= COALESCE(p_total_ore, 0) THEN
    IF p_status <> 'paid' THEN
      RAISE EXCEPTION 'Full betalning ska markera fakturan som betald';
    END IF;
    RETURN;
  END IF;

  IF p_paid_amount_ore = 0 THEN
    RAISE EXCEPTION 'Beloppet måste vara större än 0';
  END IF;

  IF p_status = 'paid' THEN
    RAISE EXCEPTION 'Delbetalning behåller status utfärdad';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION assert_invoice_payment_state(text, bigint, date, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION assert_invoice_payment_state(text, bigint, date, bigint) TO service_role;

CREATE OR REPLACE FUNCTION invoices_guard_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_label text;
  v_old jsonb;
  v_new jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      v_label := COALESCE(OLD.invoice_number, OLD.id::text);
      RAISE EXCEPTION 'Faktura % är % och kan inte raderas', v_label, invoice_status_sv(OLD.status);
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'void' THEN
    v_label := COALESCE(OLD.invoice_number, OLD.id::text);
    RAISE EXCEPTION 'Faktura % är makulerad och kan inte ändras', v_label;
  END IF;

  IF OLD.status <> 'draft' THEN
    v_label := COALESCE(OLD.invoice_number, OLD.id::text);

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (
        (OLD.status = 'issued' AND NEW.status IN ('paid', 'void'))
        OR (OLD.status = 'paid' AND NEW.status IN ('issued', 'void'))
      ) THEN
        RAISE EXCEPTION 'Faktura % kan inte få status %', v_label, invoice_status_sv(NEW.status);
      END IF;
    END IF;

    v_old := to_jsonb(OLD)
      - 'status' - 'paid_at' - 'paid_amount_ore' - 'payment_reference' - 'payment_note' - 'updated_at';
    v_new := to_jsonb(NEW)
      - 'status' - 'paid_at' - 'paid_amount_ore' - 'payment_reference' - 'payment_note' - 'updated_at';
    IF v_old IS DISTINCT FROM v_new THEN
      RAISE EXCEPTION 'Faktura % är % och kan inte ändras', v_label, invoice_status_sv(OLD.status);
    END IF;

    IF NEW.status = 'void' THEN
      IF NEW.paid_at IS DISTINCT FROM OLD.paid_at
        OR NEW.paid_amount_ore IS DISTINCT FROM OLD.paid_amount_ore
        OR NEW.payment_reference IS DISTINCT FROM OLD.payment_reference
        OR NEW.payment_note IS DISTINCT FROM OLD.payment_note THEN
        RAISE EXCEPTION 'Makulering får inte ändra betalningsuppgifter';
      END IF;
    ELSE
      PERFORM assert_invoice_payment_state(
        NEW.status,
        NEW.total_ore,
        NEW.paid_at,
        NEW.paid_amount_ore
      );
    END IF;

    NEW.updated_at := now();
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION invoices_sync_order_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE dirty_wine_orders
  SET status = invoice_order_status_label(
    NEW.status,
    NEW.due_date,
    (timezone('Europe/Stockholm', now()))::date
  )
  WHERE invoice_id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS invoices_sync_order_status ON invoices;
CREATE TRIGGER invoices_sync_order_status
  AFTER UPDATE OF status, due_date, paid_at, paid_amount_ore
  ON invoices
  FOR EACH ROW
  EXECUTE FUNCTION invoices_sync_order_status();

CREATE OR REPLACE FUNCTION dirty_wine_orders_set_invoice_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text;
  v_due date;
BEGIN
  IF NEW.invoice_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT status, due_date INTO v_status, v_due
  FROM invoices
  WHERE id = NEW.invoice_id;

  IF FOUND THEN
    NEW.status := invoice_order_status_label(
      v_status,
      v_due,
      (timezone('Europe/Stockholm', now()))::date
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS dirty_wine_orders_set_invoice_status ON dirty_wine_orders;
CREATE TRIGGER dirty_wine_orders_set_invoice_status
  BEFORE INSERT OR UPDATE OF invoice_id
  ON dirty_wine_orders
  FOR EACH ROW
  EXECUTE FUNCTION dirty_wine_orders_set_invoice_status();

CREATE OR REPLACE FUNCTION refresh_invoice_order_statuses()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text := coalesce(auth.role(), auth.jwt() ->> 'role', '');
  v_count integer;
BEGIN
  IF v_role IS DISTINCT FROM 'service_role' AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  UPDATE dirty_wine_orders o
  SET status = invoice_order_status_label(
    i.status,
    i.due_date,
    (timezone('Europe/Stockholm', now()))::date
  )
  FROM invoices i
  WHERE o.invoice_id = i.id
    AND o.status IS DISTINCT FROM invoice_order_status_label(
      i.status,
      i.due_date,
      (timezone('Europe/Stockholm', now()))::date
    );

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

COMMENT ON FUNCTION refresh_invoice_order_statuses() IS
  'Rewrites linked dirty_wine_orders.status from the invoice, including Förfallen once the due date has passed.';

REVOKE ALL ON FUNCTION refresh_invoice_order_statuses() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION refresh_invoice_order_statuses() TO service_role;

CREATE OR REPLACE FUNCTION mark_invoice_paid(
  p_invoice_id uuid,
  p_paid_at date,
  p_amount_ore bigint,
  p_reference text DEFAULT NULL,
  p_note text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text := coalesce(auth.role(), auth.jwt() ->> 'role', '');
  v_inv invoices%ROWTYPE;
  v_status text;
BEGIN
  IF v_role IS DISTINCT FROM 'service_role' AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT * INTO v_inv FROM invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fakturan hittades inte';
  END IF;
  IF v_inv.status NOT IN ('issued', 'paid') THEN
    RAISE EXCEPTION 'Faktura % är % och kan inte markeras betald',
      COALESCE(v_inv.invoice_number, v_inv.id::text),
      invoice_status_sv(v_inv.status);
  END IF;
  IF p_paid_at IS NULL THEN
    RAISE EXCEPTION 'Betalningsdatum krävs';
  END IF;
  IF p_paid_at > (timezone('Europe/Stockholm', now()))::date THEN
    RAISE EXCEPTION 'Betalningsdatum kan inte ligga i framtiden';
  END IF;
  IF p_amount_ore IS NULL OR p_amount_ore < 0 THEN
    RAISE EXCEPTION 'Ogiltigt belopp';
  END IF;
  IF p_amount_ore = 0 AND COALESCE(v_inv.total_ore, 0) > 0 THEN
    RAISE EXCEPTION 'Beloppet måste vara större än 0';
  END IF;

  v_status := CASE
    WHEN p_amount_ore >= COALESCE(v_inv.total_ore, 0) THEN 'paid'
    ELSE 'issued'
  END;

  UPDATE invoices
  SET
    status = v_status,
    paid_at = p_paid_at,
    paid_amount_ore = p_amount_ore,
    payment_reference = NULLIF(left(btrim(COALESCE(p_reference, '')), 200), ''),
    payment_note = NULLIF(left(btrim(COALESCE(p_note, '')), 2000), '')
  WHERE id = p_invoice_id
  RETURNING * INTO v_inv;

  RETURN jsonb_build_object(
    'id', v_inv.id,
    'invoice_number', v_inv.invoice_number,
    'status', v_inv.status,
    'paid_at', v_inv.paid_at,
    'paid_amount_ore', v_inv.paid_amount_ore,
    'payment_reference', v_inv.payment_reference,
    'payment_note', v_inv.payment_note,
    'total_ore', v_inv.total_ore,
    'due_date', v_inv.due_date
  );
END;
$$;

COMMENT ON FUNCTION mark_invoice_paid(uuid, date, bigint, text, text) IS
  'Records a payment. Amount below total_ore keeps status issued. Amount at or above total sets status paid.';

REVOKE ALL ON FUNCTION mark_invoice_paid(uuid, date, bigint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION mark_invoice_paid(uuid, date, bigint, text, text) TO service_role;

CREATE OR REPLACE FUNCTION unmark_invoice_paid(p_invoice_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text := coalesce(auth.role(), auth.jwt() ->> 'role', '');
  v_inv invoices%ROWTYPE;
BEGIN
  IF v_role IS DISTINCT FROM 'service_role' AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT * INTO v_inv FROM invoices WHERE id = p_invoice_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Fakturan hittades inte';
  END IF;
  IF v_inv.status = 'void' OR v_inv.status = 'draft' THEN
    RAISE EXCEPTION 'Faktura % är % och har ingen betalning att ångra',
      COALESCE(v_inv.invoice_number, v_inv.id::text),
      invoice_status_sv(v_inv.status);
  END IF;
  IF v_inv.status = 'issued' AND v_inv.paid_amount_ore IS NULL THEN
    RAISE EXCEPTION 'Fakturan har ingen betalning att ångra';
  END IF;

  UPDATE invoices
  SET
    status = 'issued',
    paid_at = NULL,
    paid_amount_ore = NULL,
    payment_reference = NULL,
    payment_note = NULL
  WHERE id = p_invoice_id
  RETURNING * INTO v_inv;

  RETURN jsonb_build_object(
    'id', v_inv.id,
    'invoice_number', v_inv.invoice_number,
    'status', v_inv.status,
    'paid_at', v_inv.paid_at,
    'paid_amount_ore', v_inv.paid_amount_ore,
    'total_ore', v_inv.total_ore,
    'due_date', v_inv.due_date
  );
END;
$$;

COMMENT ON FUNCTION unmark_invoice_paid(uuid) IS
  'Clears a full or partial payment and sets status back to issued.';

REVOKE ALL ON FUNCTION unmark_invoice_paid(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION unmark_invoice_paid(uuid) TO service_role;

CREATE TABLE IF NOT EXISTS invoice_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL DEFAULT now(),
  sent_to text[] NOT NULL,
  method text NOT NULL CHECK (method IN ('email_pact', 'manual')),
  email_send_id uuid REFERENCES email_sends(id) ON DELETE SET NULL,
  message_id text,
  status text NOT NULL CHECK (status IN ('sent', 'failed', 'bounced')),
  error text,
  CONSTRAINT invoice_sends_has_recipient CHECK (cardinality(sent_to) >= 1)
);

COMMENT ON TABLE invoice_sends IS
  'Each attempt to send a B2B invoice. email_pact is Resend with the PDF attached. manual is recorded outside PACT. email_send_id stays null: email_sends is the B2C reservation log.';
COMMENT ON COLUMN invoice_sends.message_id IS
  'Provider message id (Resend email id) used to apply bounce and failure webhooks.';
COMMENT ON COLUMN invoice_sends.email_send_id IS
  'Optional link to email_sends. Invoice mail does not insert a B2C claim row.';

CREATE INDEX IF NOT EXISTS invoice_sends_invoice_id_sent_at_idx
  ON invoice_sends (invoice_id, sent_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS invoice_sends_message_id_uidx
  ON invoice_sends (message_id)
  WHERE message_id IS NOT NULL;

ALTER TABLE invoice_sends ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE invoice_sends FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE invoice_sends TO service_role;

DROP POLICY IF EXISTS "Admin full access to invoice_sends" ON invoice_sends;
CREATE POLICY "Admin full access to invoice_sends"
  ON invoice_sends
  FOR ALL
  TO authenticated
  USING (public.is_platform_admin())
  WITH CHECK (public.is_platform_admin());

UPDATE dirty_wine_orders o
SET status = invoice_order_status_label(
  i.status,
  i.due_date,
  (timezone('Europe/Stockholm', now()))::date
)
FROM invoices i
WHERE o.invoice_id = i.id
  AND o.status IS DISTINCT FROM invoice_order_status_label(
    i.status,
    i.due_date,
    (timezone('Europe/Stockholm', now()))::date
  );
