-- Invoice document language (sv/en) for preview, PDF and email copy.

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'sv';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'invoices_language_check'
  ) THEN
    ALTER TABLE invoices
      ADD CONSTRAINT invoices_language_check
      CHECK (language IN ('sv', 'en'));
  END IF;
END $$;

COMMENT ON COLUMN invoices.language IS
  'Customer-facing invoice document language: sv or en.';

-- Allow updating language on issued/paid invoices (PDF/email language) without
-- unlocking other fields. Void invoices stay fully locked except status.
CREATE OR REPLACE FUNCTION invoices_guard_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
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

  IF OLD.status <> 'draft' THEN
    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status NOT IN ('paid', 'void') THEN
      v_label := COALESCE(OLD.invoice_number, OLD.id::text);
      RAISE EXCEPTION 'Faktura % kan inte få status %', v_label, invoice_status_sv(NEW.status);
    END IF;

    v_old := to_jsonb(OLD) - 'status' - 'language' - 'updated_at';
    v_new := to_jsonb(NEW) - 'status' - 'language' - 'updated_at';
    IF v_new IS DISTINCT FROM v_old THEN
      v_label := COALESCE(OLD.invoice_number, OLD.id::text);
      RAISE EXCEPTION 'Faktura % är % och kan inte ändras', v_label, invoice_status_sv(OLD.status);
    END IF;
    NEW.updated_at := now();
  END IF;

  RETURN NEW;
END;
$$;
