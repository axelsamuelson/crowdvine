"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { appendCanvasToPdfAsA4Pages } from "@/lib/pdf-html2canvas-a4-multipage";
import {
  getHtml2CanvasPdfScale,
  html2canvasPdfBaseOptions,
} from "@/lib/pdf-html2canvas-capture";
import { v4 as uuidv4 } from "uuid";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InvoiceForm } from "@/components/admin/invoice-form";
import { InvoiceLifecycleActions } from "@/components/admin/invoice-lifecycle-actions";
import { InvoicePreview } from "@/components/admin/invoice-preview";
import type { InvoiceData } from "@/types/invoice";
import {
  deleteInvoiceDraftAction,
  getSavedInvoiceAction,
  issueInvoiceAction,
  listSavedInvoicesAction,
  saveInvoiceDraftAction,
  updateInvoiceDraftAction,
  voidInvoiceAction,
} from "@/lib/actions/invoices";
import { createDeliveryNotePdfAction } from "@/lib/actions/delivery-notes";
import type { SavedInvoice } from "@/lib/invoices/drafts";
import { savedInvoiceToInvoiceData } from "@/lib/invoices/present";
import { invoiceLockedMessage } from "@/lib/invoices/messages";
import {
  FileDown,
  FileUp,
  FilePlus2,
  ChevronDown,
  Trash2,
  ClipboardList,
  Download,
  Truck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { computeInvoiceGrandTotal } from "@/lib/invoice-total";
import type { InvoiceRecipient } from "@/app/api/admin/invoice-recipients/route";
import type { InvoiceSenderDefaults } from "@/app/api/admin/invoice-sender-defaults/route";
import {
  applySenderDefaultsToInvoice,
  DEFAULT_SHIP_TO_SAME_AS_BILL_TO,
  formatB2bBillToName,
  formatB2bLineDescription,
  INVOICE_FOOTER_FALLBACK,
} from "@/lib/invoices/b2b-format";

interface InvoiceGeneratorProps {
  /** After a manual invoice is saved as an offline order, parent can switch tab / refetch. */
  onOfflineOrderCreated?: () => void;
  /** Pre-fill form when opening an existing DB order (Dirty Wine). */
  initialInvoice?: InvoiceData;
  /** When set, "Spara som order" PATCHes this row instead of POSTing a new one. */
  offlineOrderId?: string;
  /** Called after a successful PATCH to an existing offline order. */
  onOrderUpdated?: () => void;
  /** Open a saved invoice from the Fakturor list. */
  initialSavedInvoiceId?: string | null;
  /** Bumps when the same id is opened again. */
  openNonce?: number;
  onInvoiceCleared?: () => void;
}

export default function InvoiceGenerator(props?: InvoiceGeneratorProps) {
  const {
    onOfflineOrderCreated,
    initialInvoice,
    offlineOrderId,
    onOrderUpdated,
    initialSavedInvoiceId,
    openNonce,
    onInvoiceCleared,
  } = props ?? {};
  const [activeTab, setActiveTab] = useState("edit");
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [creatingDeliveryNote, setCreatingDeliveryNote] = useState(false);
  const invoiceRef = useRef<HTMLDivElement>(null);
  const [senderDefaults, setSenderDefaults] = useState<InvoiceSenderDefaults | null>(null);

  const [invoiceData, setInvoiceData] = useState<InvoiceData>({
    invoiceNumber: "",
    date: new Date().toISOString().split("T")[0],
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    companyName: "",
    companyLogo: "",
    companyDetails: "",
    fromName: "",
    fromEmail: "",
    fromAddress: "",
    fromPostalCode: "",
    fromCity: "",
    fromCountry: "",
    toName: "",
    toEmail: "",
    toAddress: "",
    toPostalCode: "",
    toCity: "",
    toCountry: "",
    toContactName: "",
    shipToSameAsBillTo: DEFAULT_SHIP_TO_SAME_AS_BILL_TO,
    shipToName: "",
    shipToAddress: "",
    shipToPostalCode: "",
    shipToCity: "",
    shipToCountry: "",
    clearingNumber: "",
    accountNumber: "",
    reference: "",
    paymentTerms: "",
    shippingHandlingAmount: 0,
    items: [],
    notes: "",
    taxRate: 25,
    currency: "SEK",
    footer: INVOICE_FOOTER_FALLBACK,
    language: "sv",
    discountType: "percentage",
    discountValue: 0,
    applyInvoiceDiscountToDiscountedItems: true,
  });

  const [savedInvoices, setSavedInvoices] = useState<SavedInvoice[]>([]);
  const [savedInvoiceId, setSavedInvoiceId] = useState<string | null>(null);
  const [savedStatus, setSavedStatus] = useState<SavedInvoice["status"] | null>(null);
  const [loadedInvoice, setLoadedInvoice] = useState<SavedInvoice | null>(null);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [paymentTermsDays, setPaymentTermsDays] = useState(30);
  const [issuing, setIssuing] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [dirtyWineLogoUrl, setDirtyWineLogoUrl] = useState<string | null>(null);
  const [recipients, setRecipients] = useState<InvoiceRecipient[]>([]);
  const [selectedRecipientId, setSelectedRecipientId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/invoice-recipients")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setRecipients(Array.isArray(data) ? data : []))
      .catch(() => setRecipients([]));
  }, []);

  useEffect(() => {
    fetch("/api/admin/invoice-sender-defaults")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setSenderDefaults(data))
      .catch(() => setSenderDefaults(null));
  }, []);

  useEffect(() => {
    if (!senderDefaults) return;
    setInvoiceData((prev) => {
      if (prev.companyName !== "" || prev.fromName !== "") return prev;
      const applied = applySenderDefaultsToInvoice(senderDefaults);
      return { ...prev, ...applied };
    });
  }, [senderDefaults]);

  useEffect(() => {
    if (!initialInvoice) return;
    setInvoiceData(initialInvoice);
    setSavedInvoiceId(null);
    setSavedStatus(null);
    setLoadedInvoice(null);
    setSelectedRecipientId(null);
    setActiveTab("edit");
  }, [initialInvoice]);

  const applyRecipient = (r: InvoiceRecipient) => {
    setInvoiceData((prev) => ({
      ...prev,
      toName: formatB2bBillToName(r.company_name, r.primary_contact?.name) || prev.toName,
      toEmail: r.email || prev.toEmail,
      toAddress: r.address || prev.toAddress,
      toPostalCode: r.postal_code ?? prev.toPostalCode,
      toCity: r.city ?? prev.toCity,
      toCountry: prev.toCountry || "",
      toContactName: r.primary_contact?.name ?? "",
    }));
    setSelectedRecipientId(r.id);
  };

  useEffect(() => {
    fetch("/api/site-content/header_logo_dirtywine", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        const url = data?.value?.trim();
        if (url && url !== "null") setDirtyWineLogoUrl(url);
      })
      .catch(() => {});
  }, []);

  const refreshSavedInvoices = useCallback(() => {
    listSavedInvoicesAction()
      .then((result) => {
        if (result.ok) setSavedInvoices(result.data);
      })
      .catch(() => setSavedInvoices([]));
  }, []);

  useEffect(() => {
    refreshSavedInvoices();
  }, [refreshSavedInvoices]);

  const applySavedInvoice = useCallback(
    (invoice: SavedInvoice) => {
      setInvoiceData(savedInvoiceToInvoiceData(invoice, senderDefaults));
      setSavedInvoiceId(invoice.id);
      setSavedStatus(invoice.status);
      setLoadedInvoice(invoice);
      setSelectedRecipientId(invoice.recipient_id);
      setDeliveryDate(invoice.delivery_date ?? "");
      setPaymentTermsDays(invoice.payment_terms_days);
    },
    [senderDefaults],
  );

  const applySavedRef = useRef(applySavedInvoice);
  applySavedRef.current = applySavedInvoice;

  useEffect(() => {
    if (!initialSavedInvoiceId) return;
    let cancelled = false;
    getSavedInvoiceAction(initialSavedInvoiceId).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      applySavedRef.current(result.data);
    });
    return () => {
      cancelled = true;
    };
  }, [initialSavedInvoiceId, openNonce]);

  const handleSaveDraft = async (): Promise<string | null> => {
    if (savedStatus && savedStatus !== "draft") {
      toast.error(
        savedInvoiceId
          ? invoiceLockedMessage(
              savedInvoices.find((row) => row.id === savedInvoiceId)?.invoice_number ?? null,
              savedStatus,
            )
          : "Fakturan kan inte ändras",
      );
      return null;
    }
    if (!selectedRecipientId) {
      toast.error("Välj företag under Kund (fakturera till).");
      return null;
    }
    if (!invoiceData.items.length) {
      toast.error("Lägg till minst en fakturarad.");
      return null;
    }
    if (invoiceData.items.some((item) => !item.description.trim())) {
      toast.error("Varje rad behöver en beskrivning.");
      return null;
    }
    const lines = invoiceData.items.map((item) => ({
      description: item.description.trim(),
      quantity: item.quantity,
      unit_price_sek:
        item.currency === invoiceData.currency ? item.price : item.price * (item.exchangeRate || 1),
      vat_rate: invoiceData.taxRate,
    }));
    const hasShip =
      !invoiceData.shipToSameAsBillTo &&
      Boolean(
        invoiceData.shipToName?.trim() ||
          invoiceData.shipToAddress?.trim() ||
          invoiceData.shipToPostalCode?.trim() ||
          invoiceData.shipToCity?.trim(),
      );
    const payload = {
      recipient_id: selectedRecipientId,
      delivery_date: deliveryDate || null,
      payment_terms_days: paymentTermsDays,
      notes: invoiceData.notes.trim() || null,
      discount_type: invoiceData.discountType,
      discount_value: invoiceData.discountValue,
      language: invoiceData.language ?? "sv",
      ship_to: hasShip
        ? {
            name: invoiceData.shipToName ?? "",
            address: invoiceData.shipToAddress ?? "",
            postal_code: invoiceData.shipToPostalCode ?? "",
            city: invoiceData.shipToCity ?? "",
            contact: invoiceData.shipToContact?.trim() || null,
            country: invoiceData.shipToCountry?.trim() || null,
          }
        : null,
      lines,
    };
    const result = savedInvoiceId
      ? await updateInvoiceDraftAction({ invoice_id: savedInvoiceId, ...payload })
      : await saveInvoiceDraftAction(payload);
    if (!result.ok) {
      toast.error(result.error);
      return null;
    }
    applySavedInvoice(result.data);
    refreshSavedInvoices();
    toast.success("Utkast sparat.");
    return result.data.id;
  };

  const handleIssue = async () => {
    setIssuing(true);
    try {
      const id = await handleSaveDraft();
      if (!id) return;
      const result = await issueInvoiceAction(id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      applySavedInvoice(result.data);
      refreshSavedInvoices();
      toast.success(`Faktura ${result.data.invoice_number ?? ""} utfärdad.`);
    } finally {
      setIssuing(false);
    }
  };

  const handleVoid = async () => {
    if (!savedInvoiceId) return;
    if (!window.confirm("Makulera fakturan och återför flaskorna till pallagret?")) return;
    const result = await voidInvoiceAction(savedInvoiceId);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    applySavedInvoice(result.data);
    refreshSavedInvoices();
    toast.success("Fakturan är makulerad och lagret är återfört.");
  };

  const handleLoadSaved = async (id: string) => {
    const result = await getSavedInvoiceAction(id);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    applySavedInvoice(result.data);
  };

  const handleSaveAsOfflineOrder = async () => {
    if (!invoiceData.items?.length) {
      toast.error("Lägg till minst en fakturarad.");
      return;
    }
    if (!invoiceData.toName?.trim() && !invoiceData.toEmail?.trim()) {
      toast.error("Fyll i kundnamn eller e-post under Kund (fakturera till).");
      return;
    }
    setSavingOrder(true);
    try {
      const isUpdate = Boolean(offlineOrderId);
      let invoiceId = savedInvoiceId;
      if (!isUpdate) {
        invoiceId = await handleSaveDraft();
        if (!invoiceId) return;
      }
      const res = await fetch(
        isUpdate
          ? `/api/admin/bookings/dirty-wine-orders/${offlineOrderId}`
          : "/api/admin/bookings/dirty-wine-orders",
        {
          method: isUpdate ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ invoice: invoiceData, invoice_id: invoiceId }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(typeof data.error === "string" ? data.error : "Kunde inte spara order.");
        return;
      }
      if (isUpdate) {
        toast.success("Order uppdaterad.");
        onOrderUpdated?.();
      } else {
        toast.success("Order sparad som offline (manuell faktura).");
        onOfflineOrderCreated?.();
      }
    } catch {
      toast.error("Nätverksfel – försök igen.");
    } finally {
      setSavingOrder(false);
    }
  };

  const handleNewInvoice = () => {
    const applied = applySenderDefaultsToInvoice(senderDefaults);
    setInvoiceData({
      invoiceNumber: "",
      date: new Date().toISOString().split("T")[0],
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      companyName: applied.companyName ?? "",
      companyLogo: applied.companyLogo ?? "",
      companyDetails: applied.companyDetails ?? "",
      companyOrgNumber: applied.companyOrgNumber ?? "",
      companyVatNumber: applied.companyVatNumber ?? "",
      companyExciseNumber: applied.companyExciseNumber ?? "",
      fromName: applied.fromName ?? "",
      fromEmail: applied.fromEmail ?? "",
      fromAddress: applied.fromAddress ?? "",
      fromPostalCode: applied.fromPostalCode ?? "",
      fromCity: applied.fromCity ?? "",
      fromCountry: applied.fromCountry ?? "",
      toName: "",
      toEmail: "",
      toAddress: "",
      toPostalCode: "",
      toCity: "",
      toCountry: "",
      toContactName: "",
      shipToSameAsBillTo: DEFAULT_SHIP_TO_SAME_AS_BILL_TO,
      shipToName: "",
      shipToAddress: "",
      shipToPostalCode: "",
      shipToCity: "",
      shipToCountry: "",
      clearingNumber: applied.clearingNumber ?? "",
      accountNumber: applied.accountNumber ?? "",
      reference: "",
      paymentTerms: applied.paymentTerms ?? "",
      shippingHandlingAmount: 0,
      items: [],
      notes: "",
      taxRate: 25,
      currency: "SEK",
      footer: applied.footer ?? INVOICE_FOOTER_FALLBACK,
      language: "sv",
      discountType: "percentage",
      discountValue: 0,
      applyInvoiceDiscountToDiscountedItems: true,
    });
    setSavedInvoiceId(null);
    setSavedStatus(null);
    setLoadedInvoice(null);
    onInvoiceCleared?.();
    setDeliveryDate("");
    setPaymentTermsDays(30);
    setSelectedRecipientId(null);
  };

  const handleDeleteDraft = async (id: string) => {
    const result = await deleteInvoiceDraftAction(id);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (savedInvoiceId === id) handleNewInvoice();
    refreshSavedInvoices();
  };

  const handleInvoiceChange = (field: string, value: string | number | boolean) => {
    if (field === "currency") {
      const updatedItems = invoiceData.items.map((item) => {
        if (item.currency === invoiceData.currency) {
          return { ...item, currency: String(value), exchangeRate: 1 };
        }
        return item;
      });
      setInvoiceData({ ...invoiceData, [field]: value, items: updatedItems } as InvoiceData);
      return;
    }
    if (field === "language") {
      const language = value === "en" ? "en" : "sv";
      const autoSv = `${paymentTermsDays} dagar`;
      const autoEn = `${paymentTermsDays} days`;
      const currentTerms = invoiceData.paymentTerms.trim();
      const nextTerms =
        !currentTerms || currentTerms === autoSv || currentTerms === autoEn
          ? language === "en"
            ? autoEn
            : autoSv
          : invoiceData.paymentTerms;
      setInvoiceData({
        ...invoiceData,
        language,
        paymentTerms: nextTerms,
      });
      return;
    }
    setInvoiceData({ ...invoiceData, [field]: value } as InvoiceData);
  };

  const handleItemChange = (id: string, field: string, value: string | number) => {
    const updatedItems = invoiceData.items.map((item) => {
      if (item.id === id) {
        if (field === "currency") {
          const exchangeRate = value === invoiceData.currency ? 1 : item.exchangeRate;
          return { ...item, currency: String(value), exchangeRate };
        }

        if (field === "quantity" || field === "price" || field === "exchangeRate" || field === "discountValue") {
          return { ...item, [field]: Number(value) || 0 };
        }

        return { ...item, [field]: value };
      }
      return item;
    });
    setInvoiceData({ ...invoiceData, items: updatedItems });
  };

  const addItem = () => {
    setInvoiceData({
      ...invoiceData,
      items: [
        ...invoiceData.items,
        {
          id: uuidv4(),
          description: "",
          quantity: 1,
          price: 0,
          currency: invoiceData.currency,
          exchangeRate: 1,
          discountType: "percentage",
          discountValue: 0,
        },
      ],
    });
  };

  /** Add a line item from a selected wine. Uses warehouse (B2B) price exkl. moms by default, same as tasting summary / dirtywine.se. */
  const addItemFromWine = (wine: {
    wine_name: string;
    vintage: string;
    producers?: { name?: string } | null;
    base_price_cents?: number | null;
    b2b_price_excl_vat?: number | null;
  }) => {
    const description = formatB2bLineDescription(
      wine.wine_name,
      wine.vintage,
      wine.producers?.name,
    );
    const warehousePrice = wine.b2b_price_excl_vat ?? null;
    const price = warehousePrice ?? (wine.base_price_cents ?? 0) / 100;
    setInvoiceData({
      ...invoiceData,
      items: [
        ...invoiceData.items,
        {
          id: uuidv4(),
          description,
          quantity: 6,
          price: Math.round(price * 100) / 100,
          currency: invoiceData.currency,
          exchangeRate: 1,
          discountType: "percentage",
          discountValue: 0,
        },
      ],
    });
  };

  const removeItem = (id: string) => {
    setInvoiceData({
      ...invoiceData,
      items: invoiceData.items.filter((item) => item.id !== id),
    });
  };

  const calculateItemDiscount = (item: (typeof invoiceData.items)[0]) => {
    const itemSubtotal = item.quantity * item.price;
    if (item.discountValue <= 0) return 0;

    if (item.discountType === "percentage") {
      return itemSubtotal * (item.discountValue / 100);
    } else {
      return Math.min(item.discountValue, itemSubtotal);
    }
  };

  const calculateItemTotal = (item: (typeof invoiceData.items)[0]) => {
    const itemSubtotal = item.quantity * item.price;
    const itemDiscount = calculateItemDiscount(item);
    const itemNetTotal = itemSubtotal - itemDiscount;

    return item.currency === invoiceData.currency ? itemNetTotal : itemNetTotal * item.exchangeRate;
  };

  const calculateSubtotal = () => {
    return invoiceData.items.reduce((sum, item) => sum + calculateItemTotal(item), 0);
  };

  const calculateTotalItemDiscounts = () => {
    return invoiceData.items.reduce((sum, item) => {
      const itemDiscount = calculateItemDiscount(item);
      return sum + (item.currency === invoiceData.currency ? itemDiscount : itemDiscount * item.exchangeRate);
    }, 0);
  };

  const calculateDiscount = () => {
    if (invoiceData.discountValue <= 0) return 0;

    let discountableAmount = 0;

    if (invoiceData.applyInvoiceDiscountToDiscountedItems) {
      discountableAmount = calculateSubtotal();
    } else {
      discountableAmount = invoiceData.items.reduce((sum, item) => {
        if (item.discountValue > 0) return sum;
        const itemTotal = item.quantity * item.price;
        return sum + (item.currency === invoiceData.currency ? itemTotal : itemTotal * item.exchangeRate);
      }, 0);
    }

    if (invoiceData.discountType === "percentage") {
      return discountableAmount * (invoiceData.discountValue / 100);
    } else {
      return Math.min(invoiceData.discountValue, discountableAmount);
    }
  };

  const calculateTaxableAmount = () => {
    return calculateSubtotal() - calculateDiscount();
  };

  const calculateShipping = () => {
    return Number(invoiceData.shippingHandlingAmount) || 0;
  };

  /** Total excl. VAT (after discount + shipping), used as base for VAT */
  const calculateTotalExclVAT = () => {
    return calculateTaxableAmount() + calculateShipping();
  };

  const calculateTax = () => {
    return calculateTotalExclVAT() * (invoiceData.taxRate / 100);
  };

  const calculateTotal = () => computeInvoiceGrandTotal(invoiceData);

  const handleDownloadPdf = async () => {
    if (savedInvoiceId) {
      const result = await getSavedInvoiceAction(savedInvoiceId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (!result.data.lines.length) {
        toast.error("Lägg till minst en rad på fakturan innan du laddar ner PDF.");
        return;
      }
      applySavedInvoice(result.data);
    } else if (!invoiceData.items?.length) {
      toast.error("Lägg till minst en rad på fakturan innan du laddar ner PDF.");
      return;
    }

    const previousTab = activeTab;
    setActiveTab("preview");
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

    const el = invoiceRef.current;
    if (!el) {
      toast.error("Kunde inte skapa PDF. Öppna fliken Förhandsgranska och försök igen.");
      return;
    }

    setDownloadingPdf(true);
    try {
      const canvas = await html2canvas(el, {
        ...html2canvasPdfBaseOptions,
        scale: getHtml2CanvasPdfScale(el),
      });

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      appendCanvasToPdfAsA4Pages(pdf, canvas);
      const safeNumber = (invoiceData.invoiceNumber || "faktura").replace(
        /[^\w.-]+/g,
        "_",
      );
      pdf.save(`invoice-${safeNumber}.pdf`);
    } catch (err) {
      console.error("PDF export failed:", err);
      toast.error("Kunde inte skapa PDF");
    } finally {
      setDownloadingPdf(false);
      if (previousTab !== "preview") {
        setActiveTab(previousTab);
      }
    }
  };

  const handleCreateDeliveryNote = async () => {
    if (!savedInvoiceId) {
      toast.error("Spara fakturan som utkast innan du skapar en leveranssedel.");
      return;
    }
    setCreatingDeliveryNote(true);
    try {
      const result = await createDeliveryNotePdfAction(savedInvoiceId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const bytes = Uint8Array.from(atob(result.data.pdf_base64), (char) => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = result.data.filename;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Leveranssedel ${result.data.note_number} skapad`);
    } catch (error) {
      console.error("Delivery note failed:", error);
      toast.error("Kunde inte skapa leveranssedeln");
    } finally {
      setCreatingDeliveryNote(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setInvoiceData({
          ...invoiceData,
          companyLogo: reader.result as string,
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSelectRecipient = (id: string | null) => {
    if (!id) {
      setSelectedRecipientId(null);
      return;
    }
    const r = recipients.find((x) => x.id === id);
    if (r) applyRecipient(r);
  };

  const invoiceToolbarBtn =
    "min-h-[44px] h-auto shrink-0 gap-2 rounded-lg px-3.5 text-xs font-medium [&_svg]:size-4 [&_svg]:shrink-0";

  const invoicePdfBtnClass = cn(
    invoiceToolbarBtn,
    "border border-zinc-300 bg-white text-zinc-900 shadow-sm hover:bg-zinc-50",
    "dark:border-zinc-500 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700",
  );

  return (
    <div className="w-full max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div
          className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-muted/50 p-1 shadow-sm dark:border-zinc-700 dark:bg-[#1C1C1F]"
          role="group"
          aria-label="Utkast"
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  invoiceToolbarBtn,
                  "border-border bg-background shadow-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100",
                )}
              >
                <FileUp className="opacity-90" aria-hidden />
                Öppna utkast
                <ChevronDown className="opacity-70" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="w-72 max-h-[280px] overflow-y-auto dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            {savedInvoices.length === 0 ? (
              <div className="py-4 px-3 text-center text-sm text-muted-foreground dark:text-zinc-400">
                Inga sparade fakturor
              </div>
            ) : (
              savedInvoices.map((invoice) => {
                const label = invoice.invoice_number
                  ? `${invoice.invoice_number} · ${invoice.recipient?.company_name || "Företag"}`
                  : `Utkast · ${invoice.recipient?.company_name || "Företag"}`;
                return (
                <div key={invoice.id} className="flex items-center gap-0">
                  <DropdownMenuItem
                    onClick={() => void handleLoadSaved(invoice.id)}
                    className="min-h-[44px] flex-1 min-w-0"
                  >
                    <span className="truncate">{label}</span>
                  </DropdownMenuItem>
                  {invoice.status === "draft" ? (
                    <DropdownMenuItem
                      className="min-h-[44px] w-11 p-0 justify-center text-muted-foreground hover:text-destructive"
                      onSelect={(e) => {
                        e.preventDefault();
                        void handleDeleteDraft(invoice.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </DropdownMenuItem>
                  ) : null}
                </div>
                );
              })
            )}
          </DropdownMenuContent>
        </DropdownMenu>
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleSaveDraft()}
            disabled={savedStatus !== null && savedStatus !== "draft"}
            className={cn(
              invoiceToolbarBtn,
              "border-border bg-background shadow-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100",
            )}
          >
            <FileDown className="opacity-90" aria-hidden />
            {savedInvoiceId && savedStatus === "draft" ? "Uppdatera utkast" : "Spara som utkast"}
          </Button>
        </div>

        <Button
          type="button"
          variant="default"
          onClick={() => void handleIssue()}
          disabled={issuing || savingOrder || (savedStatus !== null && savedStatus !== "draft")}
          className={cn(invoiceToolbarBtn, "bg-gray-900 text-white dark:bg-zinc-50 dark:text-zinc-900")}
        >
          {issuing ? "Utfärdar…" : savedStatus && savedStatus !== "draft" ? "Utfärdad" : "Utfärda faktura"}
        </Button>
        {savedInvoiceId && (savedStatus === "issued" || savedStatus === "paid") ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleVoid()}
            className={cn(invoiceToolbarBtn, "border-border")}
          >
            Makulera
          </Button>
        ) : null}

        <Button
          type="button"
          variant="default"
          onClick={handleSaveAsOfflineOrder}
          disabled={savingOrder || downloadingPdf}
          className={cn(
            invoiceToolbarBtn,
            "border border-primary/30 bg-primary/25 px-4 font-semibold text-primary shadow-sm ring-1 ring-border/20",
            "hover:bg-primary/35 hover:shadow-md disabled:opacity-60",
            "dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100 dark:ring-zinc-700/50 dark:hover:bg-zinc-700",
          )}
        >
          <ClipboardList aria-hidden />
          {savingOrder ? "Sparar…" : offlineOrderId ? "Uppdatera order" : "Spara som order"}
          {!offlineOrderId ? (
            <span className="hidden font-normal opacity-80 sm:inline">(offline)</span>
          ) : null}
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() => void handleDownloadPdf()}
          disabled={downloadingPdf || savingOrder}
          className={invoicePdfBtnClass}
        >
          <Download aria-hidden />
          {downloadingPdf ? "Skapar PDF…" : "Ladda ner PDF"}
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() => void handleCreateDeliveryNote()}
          disabled={!savedInvoiceId || creatingDeliveryNote || downloadingPdf}
          className={invoicePdfBtnClass}
        >
          <Truck aria-hidden />
          {creatingDeliveryNote ? "Skapar sedel…" : "Leveranssedel"}
        </Button>

        <Button
          type="button"
          variant="ghost"
          onClick={handleNewInvoice}
          className={cn(
            invoiceToolbarBtn,
            "px-3 text-muted-foreground hover:bg-muted hover:text-foreground dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100",
          )}
        >
          <FilePlus2 aria-hidden />
          Ny faktura
        </Button>
      </div>

      {loadedInvoice && loadedInvoice.status !== "draft" ? (
        <InvoiceLifecycleActions
          invoice={loadedInvoice}
          onUpdated={(invoice) => {
            applySavedInvoice(invoice);
            refreshSavedInvoices();
          }}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 max-w-3xl">
        <label className="text-xs text-muted-foreground dark:text-zinc-400">
          Leveransdatum
          <input
            type="date"
            value={deliveryDate}
            onChange={(event) => setDeliveryDate(event.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm text-foreground dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
        <label className="text-xs text-muted-foreground dark:text-zinc-400">
          Betalningsvillkor (dagar)
          <input
            type="number"
            min={0}
            max={365}
            value={paymentTermsDays}
            onChange={(event) => setPaymentTermsDays(Number(event.target.value) || 0)}
            className="mt-1 min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm text-foreground dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
        <label className="text-xs text-muted-foreground dark:text-zinc-400">
          Fakturans språk
          <select
            value={invoiceData.language ?? "sv"}
            onChange={(event) =>
              handleInvoiceChange("language", event.target.value === "en" ? "en" : "sv")
            }
            className="mt-1 min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm text-foreground dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="sv">Svenska</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2 rounded-xl border border-border bg-muted p-1 text-muted-foreground dark:border-zinc-700 dark:bg-zinc-900/80 dark:text-zinc-400">
          <TabsTrigger
            value="edit"
            className="rounded-lg text-xs font-medium text-muted-foreground data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm dark:text-zinc-400 dark:data-[state=active]:bg-[#1C1C1F] dark:data-[state=active]:text-zinc-100 dark:data-[state=active]:shadow-sm"
          >
            Redigera faktura
          </TabsTrigger>
          <TabsTrigger
            value="preview"
            className="rounded-lg text-xs font-medium text-muted-foreground data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm dark:text-zinc-400 dark:data-[state=active]:bg-[#1C1C1F] dark:data-[state=active]:text-zinc-100 dark:data-[state=active]:shadow-sm"
          >
            Förhandsgranska
          </TabsTrigger>
        </TabsList>

        <TabsContent value="edit" className="mt-6">
          <InvoiceForm
            invoiceData={invoiceData}
            handleInvoiceChange={handleInvoiceChange}
            handleItemChange={handleItemChange}
            handleLogoUpload={handleLogoUpload}
            addItem={addItem}
            addItemFromWine={addItemFromWine}
            recipients={recipients}
            selectedRecipientId={selectedRecipientId}
            onSelectRecipient={handleSelectRecipient}
            removeItem={removeItem}
            calculateItemDiscount={calculateItemDiscount}
            calculateItemTotal={calculateItemTotal}
            calculateTotalItemDiscounts={calculateTotalItemDiscounts}
            calculateSubtotal={calculateSubtotal}
            calculateDiscount={calculateDiscount}
            calculateTaxableAmount={calculateTaxableAmount}
            calculateTax={calculateTax}
            calculateTotal={calculateTotal}
          />
        </TabsContent>

        <TabsContent value="preview" className="mt-6">
          <Card className="rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm dark:border-zinc-700 dark:bg-[#1C1C1F] dark:text-zinc-100">
            <div ref={invoiceRef}>
              <InvoicePreview
                invoiceData={invoiceData}
                dirtyWineLogoUrl={dirtyWineLogoUrl}
                calculateItemDiscount={calculateItemDiscount}
                calculateItemTotal={calculateItemTotal}
                calculateTotalItemDiscounts={calculateTotalItemDiscounts}
                calculateSubtotal={calculateSubtotal}
                calculateDiscount={calculateDiscount}
                calculateTaxableAmount={calculateTaxableAmount}
                calculateShipping={calculateShipping}
                calculateTotalExclVAT={calculateTotalExclVAT}
                calculateTax={calculateTax}
                calculateTotal={calculateTotal}
              />
            </div>
            <div className="mt-6 flex justify-end border-t border-border pt-6 dark:border-zinc-700">
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleDownloadPdf()}
                disabled={downloadingPdf}
                className={invoicePdfBtnClass}
              >
                <Download aria-hidden />
                {downloadingPdf ? "Skapar PDF…" : "Ladda ner PDF"}
              </Button>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
