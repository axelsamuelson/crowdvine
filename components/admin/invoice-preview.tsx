import type { InvoiceData } from "@/types/invoice";
import {
  formatInvoiceCurrency,
  formatInvoiceDate,
  invoiceDocumentCopy,
  parseInvoiceLanguage,
} from "@/lib/invoices/document-copy";
import { invoicePaymentReferenceLine } from "@/lib/invoices/status";

interface InvoicePreviewProps {
  invoiceData: InvoiceData;
  /** Optional Dirty Wine logo URL to show on the invoice (e.g. from site content). */
  dirtyWineLogoUrl?: string | null;
  calculateItemDiscount: (item: InvoiceData["items"][0]) => number;
  calculateItemTotal: (item: InvoiceData["items"][0]) => number;
  calculateTotalItemDiscounts: () => number;
  calculateSubtotal: () => number;
  calculateDiscount: () => number;
  calculateTaxableAmount: () => number;
  calculateShipping: () => number;
  calculateTotalExclVAT: () => number;
  calculateTax: () => number;
  calculateTotal: () => number;
}

export function InvoicePreview({
  invoiceData,
  dirtyWineLogoUrl,
  calculateItemDiscount,
  calculateItemTotal,
  calculateTotalItemDiscounts,
  calculateSubtotal,
  calculateDiscount,
  calculateTaxableAmount,
  calculateShipping,
  calculateTotalExclVAT,
  calculateTax,
  calculateTotal,
}: InvoicePreviewProps) {
  const language = parseInvoiceLanguage(invoiceData.language);
  const t = invoiceDocumentCopy(language);
  const money = (amount: number, currency = invoiceData.currency) =>
    formatInvoiceCurrency(amount, currency, language);
  const showDirtyWineLogo = Boolean(dirtyWineLogoUrl?.trim());
  const paymentReference = invoicePaymentReferenceLine(
    invoiceData.invoiceNumber,
    language,
  );

  return (
    <div className="bg-white text-black p-8 min-h-[29.7cm] w-full">
      <div className="mb-8">
        <div className="flex justify-between items-start mb-6">
          <div className="flex items-start gap-4">
            {showDirtyWineLogo && (
              <div className="h-14 relative flex-shrink-0" style={{ minWidth: "140px" }}>
                <img
                  src={dirtyWineLogoUrl!}
                  alt="Dirty Wine"
                  className="h-full w-full object-contain object-left"
                />
              </div>
            )}
            {invoiceData.companyLogo && (
              <div className="h-16 w-16 relative">
                <img
                  src={invoiceData.companyLogo || "/placeholder.svg"}
                  alt="Company Logo"
                  className="h-full w-full object-contain"
                />
              </div>
            )}
          </div>
          <div className="text-right">
            {invoiceData.companyName && <p className="font-bold">{invoiceData.companyName}</p>}
            {(invoiceData.companyOrgNumber?.trim() ||
              invoiceData.companyVatNumber?.trim() ||
              invoiceData.companyExciseNumber?.trim() ||
              invoiceData.companyDetails?.trim()) ? (
              <div className="text-sm text-black/70">
                {invoiceData.companyOrgNumber?.trim() && (
                  <p>
                    {t.orgNumber}: {invoiceData.companyOrgNumber}
                  </p>
                )}
                {invoiceData.companyVatNumber?.trim() && (
                  <p>
                    {t.vatNumber}: {invoiceData.companyVatNumber}
                  </p>
                )}
                {invoiceData.companyExciseNumber?.trim() && (
                  <p>
                    {t.exciseNumber}: {invoiceData.companyExciseNumber}
                  </p>
                )}
                {invoiceData.companyDetails?.trim() && (
                  <p className="whitespace-pre-line">{invoiceData.companyDetails}</p>
                )}
              </div>
            ) : null}
          </div>
        </div>

        <div className="w-full h-px bg-gray-200 my-6"></div>

        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold mb-1">{t.title}</h1>
            <p className="text-black/70">
              {t.invoiceNumber}: {invoiceData.invoiceNumber}
            </p>
          </div>
          <div className="text-right text-sm">
            <p>
              <span className="font-medium text-black/70">{t.date}:</span>{" "}
              {formatInvoiceDate(invoiceData.date, language)}
            </p>
            <p>
              <span className="font-medium text-black/70">{t.dueDate}:</span>{" "}
              {formatInvoiceDate(invoiceData.dueDate, language)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8 mb-8">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-black/70 mb-2">
            {t.from}
          </h2>
          <div className="text-black/70">
            <p className="font-semibold">{invoiceData.fromName}</p>
            <p>{invoiceData.fromEmail}</p>
            {[invoiceData.fromPostalCode, invoiceData.fromCity, invoiceData.fromCountry].some(
              (s) => s?.trim(),
            ) ? (
              <>
                {invoiceData.fromAddress?.trim() && <p>{invoiceData.fromAddress}</p>}
                {(invoiceData.fromPostalCode?.trim() || invoiceData.fromCity?.trim()) && (
                  <p>
                    {[invoiceData.fromPostalCode, invoiceData.fromCity]
                      .filter(Boolean)
                      .join(" ")}
                  </p>
                )}
                {invoiceData.fromCountry?.trim() && <p>{invoiceData.fromCountry}</p>}
              </>
            ) : (
              invoiceData.fromAddress?.trim() && (
                <p className="whitespace-pre-line">{invoiceData.fromAddress}</p>
              )
            )}
          </div>
        </div>
        <div className="mt-4 sm:mt-0">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-black/70 mb-2">
            {t.billTo}
          </h2>
          <div className="text-black/70">
            {invoiceData.toName?.trim() && (
              <p className="font-semibold">{invoiceData.toName}</p>
            )}
            {[invoiceData.toPostalCode, invoiceData.toCity, invoiceData.toCountry].some((s) =>
              s?.trim(),
            ) ? (
              <>
                {invoiceData.toAddress && <p>{invoiceData.toAddress}</p>}
                {(invoiceData.toPostalCode?.trim() || invoiceData.toCity?.trim()) && (
                  <p>
                    {[invoiceData.toPostalCode, invoiceData.toCity].filter(Boolean).join(" ")}
                  </p>
                )}
                {invoiceData.toCountry?.trim() && <p>{invoiceData.toCountry}</p>}
              </>
            ) : (
              invoiceData.toAddress && (
                <p className="whitespace-pre-line">{invoiceData.toAddress}</p>
              )
            )}
            {invoiceData.toEmail?.trim() && <p>{invoiceData.toEmail}</p>}
            {invoiceData.toContactName?.trim() && (
              <p>
                {t.contact}: {invoiceData.toContactName}
              </p>
            )}
          </div>
        </div>
      </div>

      {(invoiceData.shipToSameAsBillTo ||
        invoiceData.shipToName?.trim() ||
        invoiceData.shipToAddress?.trim() ||
        invoiceData.shipToPostalCode?.trim() ||
        invoiceData.shipToCity?.trim() ||
        invoiceData.shipToCountry?.trim()) && (
        <div className="mb-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-black/70 mb-2">
            {t.shipTo}
          </h2>
          <div className="text-black/70">
            {invoiceData.shipToSameAsBillTo ? (
              <>
                {invoiceData.toName && <p className="font-semibold">{invoiceData.toName}</p>}
                {invoiceData.toAddress && <p>{invoiceData.toAddress}</p>}
                {(invoiceData.toPostalCode?.trim() || invoiceData.toCity?.trim()) && (
                  <p>
                    {[invoiceData.toPostalCode, invoiceData.toCity].filter(Boolean).join(" ")}
                  </p>
                )}
                {invoiceData.toCountry?.trim() && <p>{invoiceData.toCountry}</p>}
                <p className="text-xs text-black/50 mt-1">{t.sameAsBillTo}</p>
              </>
            ) : (
              <>
                {invoiceData.shipToName?.trim() && (
                  <p className="font-semibold">{invoiceData.shipToName}</p>
                )}
                {invoiceData.shipToAddress?.trim() && <p>{invoiceData.shipToAddress}</p>}
                {(invoiceData.shipToPostalCode?.trim() || invoiceData.shipToCity?.trim()) && (
                  <p>
                    {[invoiceData.shipToPostalCode, invoiceData.shipToCity]
                      .filter(Boolean)
                      .join(" ")}
                  </p>
                )}
                {invoiceData.shipToCountry?.trim() && <p>{invoiceData.shipToCountry}</p>}
                {invoiceData.shipToContact?.trim() && (
                  <p>
                    {t.contact}: {invoiceData.shipToContact}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {(invoiceData.clearingNumber?.trim() ||
        invoiceData.accountNumber?.trim() ||
        invoiceData.reference?.trim() ||
        invoiceData.paymentTerms?.trim() ||
        invoiceData.invoiceNumber?.trim()) && (
        <div className="mb-8 p-4 bg-gray-50 rounded-lg border border-gray-200">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-black/70 mb-3">
            {t.paymentInfo}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm text-black/90">
            {invoiceData.clearingNumber?.trim() && (
              <div>
                <span className="font-medium text-black/70">{t.clearingNumber}:</span>{" "}
                {invoiceData.clearingNumber}
              </div>
            )}
            {invoiceData.accountNumber?.trim() && (
              <div>
                <span className="font-medium text-black/70">{t.accountNumber}:</span>{" "}
                {invoiceData.accountNumber}
              </div>
            )}
            {invoiceData.reference?.trim() && (
              <div>
                <span className="font-medium text-black/70">{t.reference}:</span>{" "}
                {invoiceData.reference}
              </div>
            )}
            {invoiceData.paymentTerms?.trim() && (
              <div>
                <span className="font-medium text-black/70">{t.paymentTerms}:</span>{" "}
                {invoiceData.paymentTerms}
              </div>
            )}
            {paymentReference && (
              <div className="sm:col-span-2">{paymentReference}</div>
            )}
          </div>
        </div>
      )}

      <div className="overflow-x-auto mb-8">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-gray-300">
              <th className="py-2 text-left text-sm font-semibold text-black/80">
                {t.description}
              </th>
              <th className="py-2 text-right text-sm font-semibold text-black/80">
                {t.quantity}
              </th>
              <th className="py-2 text-right text-sm font-semibold text-black/80">
                {t.price}
              </th>
              {invoiceData.items.some((item) => item.currency !== invoiceData.currency) && (
                <th className="py-2 text-right text-sm font-semibold text-black/80">
                  {t.currency}
                </th>
              )}
              <th className="py-2 text-right text-sm font-semibold text-black/80">
                {t.discount}
              </th>
              <th className="py-2 text-right text-sm font-semibold text-black/80">
                {t.amount}
              </th>
            </tr>
          </thead>
          <tbody>
            {invoiceData.items.map((item) => (
              <tr key={item.id} className="border-b border-gray-200">
                <td className="py-3">{item.description}</td>
                <td className="py-3 text-right">{item.quantity}</td>
                <td className="py-3 text-right">{money(item.price, item.currency)}</td>
                {invoiceData.items.some((i) => i.currency !== invoiceData.currency) && (
                  <td className="py-3 text-right">
                    {item.currency}
                    {item.currency !== invoiceData.currency && (
                      <span className="text-xs text-black/50 block">
                        {t.rate}: {item.exchangeRate}
                      </span>
                    )}
                  </td>
                )}
                <td className="py-3 text-right">
                  {item.discountValue > 0 ? (
                    <span className="text-black font-medium">
                      {item.discountType === "percentage"
                        ? `${item.discountValue}%`
                        : money(item.discountValue, item.currency)}
                    </span>
                  ) : (
                    "-"
                  )}
                </td>
                <td className="py-3 text-right">
                  {item.lineTotalOre != null
                    ? money(item.lineTotalOre / 100)
                    : item.currency !== invoiceData.currency ? (
                        <>
                          <span className="text-xs text-black/50 block">
                            {money(
                              item.quantity * item.price - calculateItemDiscount(item),
                              item.currency,
                            )}
                          </span>
                          {money(calculateItemTotal(item))}
                        </>
                      ) : (
                        money(calculateItemTotal(item))
                      )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end mb-8">
        <div className="w-full sm:w-80 min-w-[240px]">
          {(() => {
            const lineDiscount = calculateTotalItemDiscounts();
            const invoiceDiscount = calculateDiscount();
            const hasDiscount = lineDiscount > 0 || invoiceDiscount > 0;
            const linesSubtotal = calculateSubtotal();
            const afterDiscount = invoiceData.amountsOre
              ? invoiceData.amountsOre.subtotal / 100
              : calculateTaxableAmount();
            const beforeDiscount = hasDiscount ? linesSubtotal : afterDiscount;
            const discountLabel =
              invoiceData.discountValue > 0 && invoiceData.discountType === "percentage"
                ? t.discountPercent(invoiceData.discountValue)
                : t.discount;
            return (
              <>
                <div className="flex justify-between py-2 text-sm">
                  <span className="text-black/80">{t.totalExclVat}</span>
                  <span>{money(beforeDiscount)}</span>
                </div>

                {hasDiscount && (
                  <div className="flex justify-between py-2 text-sm text-black font-medium">
                    <span>{discountLabel}</span>
                    <span>-{money(lineDiscount + invoiceDiscount)}</span>
                  </div>
                )}

                <div className="flex justify-between py-2 text-sm">
                  <span className="text-black/80">{t.totalExclVatAfterDiscount}</span>
                  <span>{money(afterDiscount)}</span>
                </div>
              </>
            );
          })()}

          {calculateShipping() > 0 && (
            <div className="flex justify-between py-2 text-sm">
              <span className="text-black/80">{t.shipping}</span>
              <span>{money(calculateShipping())}</span>
            </div>
          )}

          <div className="flex justify-between py-2 text-sm">
            <span className="text-black/80">{t.taxRate}</span>
            <span>{invoiceData.taxRate}%</span>
          </div>

          <div className="flex justify-between py-2 text-sm">
            <span className="text-black/80">{t.vat}</span>
            <span>
              {money(
                invoiceData.amountsOre ? invoiceData.amountsOre.vat / 100 : calculateTax(),
              )}
            </span>
          </div>

          <div className="flex justify-between py-3 font-bold text-base border-t-2 border-gray-300 mt-2 pt-3">
            <span>{t.totalInclVat}</span>
            <span>
              {money(
                invoiceData.amountsOre
                  ? invoiceData.amountsOre.total / 100
                  : calculateTotal(),
              )}
            </span>
          </div>
        </div>
      </div>

      {invoiceData.notes && (
        <div className="mb-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-black/70 mb-2">
            {t.notes}
          </h2>
          <p className="text-black/80 whitespace-pre-line text-sm">{invoiceData.notes}</p>
        </div>
      )}

      <div className="text-center text-black/50 text-xs mt-12 border-t border-gray-200 pt-4">
        <p className="whitespace-pre-line">{invoiceData.footer}</p>
      </div>
    </div>
  );
}
