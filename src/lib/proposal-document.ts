// Propuesta / cotización como documento comercial: el mismo contenido en la página pública, el PDF que descarga el
// cliente y el PDF que descarga el dueño desde el panel (este último lee la misma respuesta pública por el token, así
// los dos documentos no pueden diferir). Moneda por país (lib/currency), partes con RNC, impuesto con su nombre,
// validez y condiciones. Textos en español o inglés.
import { formatMoney, type Lang } from '@/lib/currency';
import { DOCUMENT_LABELS_EN, downloadBrandedPdf } from '@/lib/pdf/document';

export interface ProposalDocumentLine {
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
  lineTotal: number;
}

export interface ProposalDocumentParty {
  name: string;
  legalName?: string | null;
  contactName?: string | null;
  taxId?: string | null;
  address?: string | null;
}

/** Respuesta de GET /api/public/proposals/{token}. Los campos marcados opcionales faltan en un API anterior. */
export interface ProposalDocument {
  businessName: string;
  businessLogoUrl?: string | null;
  businessPrimaryColor?: string | null;
  businessCountry?: string | null;
  businessLanguage?: string | null;
  /** "business" = abre en businessLanguage aunque el navegador diga otro; "visitor" = como siempre. */
  businessLanguagePolicy?: string | null;
  businessSlug?: string | null;
  seller?: ProposalDocumentParty | null;
  buyer?: ProposalDocumentParty | null;
  contactName?: string | null;
  taxLabel?: string | null;
  terms?: string | null;
  title: string;
  description: string | null;
  amount: number;
  currency: string;
  status: 'Draft' | 'Sent' | 'Accepted' | 'Expired' | 'Declined';
  expiresAt: string | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  createdAt: string;
  attachmentUrl: string | null;
  attachmentName: string | null;
  subtotal?: number | null;
  tax?: number | null;
  source?: string | null;
  items?: ProposalDocumentLine[] | null;
}

/** Etiqueta del documento del cliente/negocio según el país del negocio. */
export function taxIdName(country: string | null | undefined, lang: Lang): string {
  return country?.toUpperCase() === 'DO' ? 'RNC' : lang === 'en' ? 'Tax ID' : 'ID fiscal';
}

/** "Cotización" para las que pidió un cliente en la tienda o tienen líneas; "Propuesta" para las de monto plano. */
export function isQuote(doc: ProposalDocument): boolean {
  return doc.source === 'store_request' || (doc.items?.length ?? 0) > 0;
}

export function proposalText(doc: ProposalDocument, lang: Lang) {
  const t = (es: string, en: string) => (lang === 'en' ? en : es);
  const quote = isQuote(doc);
  const country = doc.businessCountry ?? null;
  const money = (n: number) => formatMoney(n, doc.currency, lang, country);
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === 'en' ? 'en-US' : 'es-DO', { day: 'numeric', month: 'long', year: 'numeric' });
  const qty = new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'es-DO', { maximumFractionDigits: 3 });
  const taxName = doc.taxLabel?.trim() || t('Impuesto', 'Tax');
  const idName = taxIdName(country, lang);
  const lineNote = (l: ProposalDocumentLine) =>
    [
      l.discountPercent > 0 ? t(`Desc. ${qty.format(l.discountPercent)} %`, `${qty.format(l.discountPercent)}% off`) : null,
      l.taxRate > 0 ? `${taxName} ${qty.format(l.taxRate)} %` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  return {
    t,
    quote,
    money,
    date,
    qty,
    taxName,
    idName,
    lineNote,
    kind: quote ? t('Cotización', 'Quote') : t('Propuesta', 'Proposal'),
    accepted: quote ? t('Cotización aceptada', 'Quote accepted') : t('Propuesta aceptada', 'Proposal accepted'),
  };
}

/** Descarga el PDF de la propuesta con la marca del negocio, en el idioma pedido. */
export async function downloadProposalPdf(doc: ProposalDocument, lang: Lang): Promise<void> {
  const x = proposalText(doc, lang);
  const { t } = x;
  const lines = doc.items ?? [];
  const seller = doc.seller;
  const buyer = doc.buyer;
  const sellerDetails = [
    seller?.legalName && seller.legalName !== doc.businessName ? seller.legalName : null,
    seller?.taxId ? `${x.idName} ${seller.taxId}` : null,
    seller?.address ?? null,
  ].filter((v): v is string => !!v);
  const buyerDetails = [
    buyer?.contactName ? t(`Contacto: ${buyer.contactName}`, `Contact: ${buyer.contactName}`) : null,
    buyer?.taxId ? `${x.idName} ${buyer.taxId}` : null,
  ].filter((v): v is string => !!v);

  await downloadBrandedPdf({
    brand: { name: doc.businessName, logoUrl: doc.businessLogoUrl, primaryColor: doc.businessPrimaryColor, details: sellerDetails },
    documentTitle: doc.title,
    counterpartLabel: buyer?.name ? t('Cliente', 'Customer') : undefined,
    counterpartName: buyer?.name ?? undefined,
    counterpartDetails: buyerDetails,
    metaLines: [
      t(`Emitida el ${x.date(doc.createdAt)}`, `Issued ${x.date(doc.createdAt)}`),
      ...(doc.expiresAt ? [t(`Válida hasta el ${x.date(doc.expiresAt)}`, `Valid until ${x.date(doc.expiresAt)}`)] : []),
    ],
    description: doc.description ?? undefined,
    items: lines.map((l) => ({
      description: l.description,
      quantity: l.quantity,
      unitPrice: x.money(l.unitPrice),
      note: x.lineNote(l) || undefined,
      total: x.money(l.lineTotal),
    })),
    subtotalLines:
      lines.length > 0 && doc.subtotal != null
        ? [
            { label: 'Subtotal', value: x.money(doc.subtotal) },
            { label: x.taxName, value: x.money(doc.tax ?? 0) },
          ]
        : undefined,
    amountValue: x.money(doc.amount),
    status:
      doc.status === 'Accepted'
        ? {
            label: x.accepted,
            tone: 'success',
            check: true,
            note: doc.acceptedByName
              ? t(
                  `Firmado por ${doc.acceptedByName}${doc.acceptedAt ? ` · ${x.date(doc.acceptedAt)}` : ''}`,
                  `Signed by ${doc.acceptedByName}${doc.acceptedAt ? ` · ${x.date(doc.acceptedAt)}` : ''}`,
                )
              : undefined,
          }
        : doc.status === 'Expired'
          ? { label: t('Vencida', 'Expired'), tone: 'neutral' }
          : undefined,
    terms: doc.terms?.trim() ? { title: t('Condiciones', 'Terms'), text: doc.terms.trim() } : undefined,
    attachmentUrl: doc.attachmentUrl ?? undefined,
    labels: lang === 'en' ? DOCUMENT_LABELS_EN : undefined,
    filename: `${x.quote ? t('cotizacion', 'quote') : t('propuesta', 'proposal')}-${doc.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`,
  });
}
