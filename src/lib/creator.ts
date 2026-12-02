// src/lib/creator.ts
// Espacio de autor (businessType 'creator'): tipos de las obras que devuelve maalca-api (Work / WorkChapter,
// ver WorkService.cs), etiquetas es/en y fetchers del lado del servidor. Qué capítulo se puede leer lo decide
// el API; aquí solo se pinta lo que llega.

export type WorkKind = 'novel' | 'poetry' | 'stories' | 'micro' | 'essay' | 'chronicle' | 'other';
export type WorkStatus = 'draft' | 'published';
export type ReadingAccess = 'free' | 'sample' | 'members' | 'closed';
/** Lo que se puede leer AHORA (incluida la ventana gratis): toda, algunos capítulos o nada. */
export type ReadableNow = 'full' | 'sample' | 'none';

export interface WorkBuyLink {
  label: string;
  url: string;
}

export interface PublicWorkSummary {
  id: string;
  slug: string;
  title: string;
  titleEn?: string | null;
  subtitle?: string | null;
  kind: WorkKind;
  synopsis?: string | null;
  synopsisEn?: string | null;
  coverUrl?: string | null;
  /** Portada de la edición en inglés (sin ella, en inglés se usa coverUrl). */
  coverUrlEn?: string | null;
  year?: number | null;
  imprint?: string | null;
  featured: boolean;
  chapterCount: number;
  readableNow: ReadableNow;
  /** Solo si hay una ventana de lectura gratis abierta ahora. */
  freeUntil?: string | null;
  buyLinks: WorkBuyLink[];
  /** La obra se abre completa para los miembros del club (ReadingAccess 'members'). */
  forMembers: boolean;
  /** imprint ya trae el nombre efectivo; imprintSlug es la página del sello si es de MaalCa y está publicada. */
  imprintSlug?: string | null;
  /** Autor de la obra (nombre impreso y su página). En el catálogo de un sello, cada obra se lee donde su autor. */
  authorName?: string | null;
  authorSlug?: string | null;
  /** Colección del sello (llave). La página del sello la agrupa con `getLiterary`. */
  collectionId?: string | null;
  /** Anunciada en borrador ("próximamente"): sin capítulos ni enlace de lectura. */
  upcoming?: boolean;
  /** Idiomas en que se puede leer: "es" + traducciones publicadas. */
  languages?: ReadingLang[] | null;
}

export interface PublicWorkChapterRef {
  number: number;
  title: string;
  wordCount: number;
  readable: boolean;
  /** Cerrado ahora, pero un miembro del club lo puede leer. */
  membersOnly: boolean;
  /** Con ?lang: este capítulo tiene traducción publicada en ese idioma (title ya viene traducido). */
  translated?: boolean;
}

/** Idiomas de lectura: "es" es el original. */
export type ReadingLang = 'es' | 'en';

export interface PublicWork {
  work: PublicWorkSummary;
  isbn?: string | null;
  contentNotice?: string | null;
  chapters: PublicWorkChapterRef[];
  /** Último capítulo que abrió este lector (solo con sesión). */
  continueAt?: number | null;
  /** Idioma en que viene el índice ("es" si no se pidió otro o no hay traducción publicada). */
  language?: ReadingLang;
  /** Idiomas en que se puede leer la obra ("es" + los que tienen capítulos traducidos y publicados). */
  languages?: ReadingLang[];
  translationCredit?: string | null;
  /** Venta directa del EPUB (null = no se vende aquí). */
  ebookSale?: { priceUsd: number; currency: string } | null;
  /** Venta impresa directa: Lulu imprime y envía (null = no se vende aquí). */
  printSale?: { priceUsd: number; currency: string } | null;
}

/** Metadatos de tienda de una obra (KDP, IngramSpark, Lulu, Draft2Digital). */
export interface WorkMetadata {
  workId: string;
  title: string;
  subtitle: string | null;
  byline: string;
  imprint: string | null;
  isbn: string | null;
  printIsbn: string | null;
  language: 'es' | 'en';
  keywords: string[];
  bisacCodes: string[];
  storeDescription: string | null;
  storeDescriptionEn: string | null;
  authorBio: string | null;
  ebookPriceUsd: number | null;
  printPriceUsd: number | null;
  aiAvailable: boolean;
  bisacOptions: { code: string; es: string; en: string }[];
}

export interface WorkMetadataSuggestion {
  keywords: string[];
  bisacCodes: string[];
  storeDescription: string | null;
  storeDescriptionEn: string | null;
  authorBio: string | null;
  costUsd: number;
}

/** Edición impresa de una obra (panel de quien vende). */
export interface PrintEdition {
  workId: string;
  canSell: boolean;
  sellerName: string;
  chargesEnabled: boolean;
  luluConfigured: boolean;
  luluSandbox: boolean;
  trim: string;
  paper: 'white' | 'cream';
  finish: 'matte' | 'gloss';
  podPackageId: string;
  pageCount: number | null;
  priceUsd: number | null;
  enabled: boolean;
  interiorUploaded: boolean;
  coverUploaded: boolean;
  interiorStatus: string | null;
  coverStatus: string | null;
  errors: string[];
  ready: boolean;
  unitCostUsd: number | null;
  coverWidthIn: number | null;
  coverHeightIn: number | null;
}

export interface PrintQuoteOption {
  level: string;
  booksUsd: number;
  shippingUsd: number;
  totalUsd: number;
  minDeliveryDate: string | null;
  maxDeliveryDate: string | null;
}

export interface ShippingAddress {
  name: string;
  street1: string;
  street2?: string;
  city: string;
  state?: string;
  postcode: string;
  country: string;
  phone: string;
}

/** Una compra directa vista por el comprador (página /{autor}/obras/{obra}/compra). */
export interface WorkPurchaseAccess {
  status: 'pending' | 'paid' | 'refunded';
  downloadToken: string | null;
  workTitle: string;
  authorName: string;
  authorSlug: string;
  workSlug: string;
  coverUrl: string | null;
  buyerName: string | null;
  languages: ReadingLang[];
  downloadsLeft: number;
  format?: 'ebook' | 'print';
  quantity?: number;
  shipCity?: string | null;
  shipCountry?: string | null;
  luluStatus?: string | null;
  trackingUrl?: string | null;
  carrier?: string | null;
}

/** Ajustes de venta directa de una obra en el panel (autor o sello). */
export interface WorkDirectSale {
  workId: string;
  canSell: boolean;
  sellerName: string;
  chargesEnabled: boolean;
  ebookPriceUsd: number | null;
  ready: boolean;
  issues: string[];
  languages: ReadingLang[];
  paidCount: number;
  paidTotal: number;
}

export interface WorkPurchaseRow {
  id: string;
  workId: string;
  workTitle: string;
  status: 'pending' | 'paid' | 'refunded';
  amount: number;
  currency: string;
  buyerName: string | null;
  buyerEmail: string;
  language: string;
  createdAt: string;
  paidAt: string | null;
  downloadCount: number;
  lastDownloadAt: string | null;
  format?: 'ebook' | 'print';
  quantity?: number;
  shipCity?: string | null;
  shipCountry?: string | null;
  luluStatus?: string | null;
  trackingUrl?: string | null;
  fulfillmentError?: string | null;
  /** "split": cobro con reparto al momento (autor y sello reciben su parte por transferencia). */
  paymentMode?: 'direct' | 'split';
  splitNetUsd?: number | null;
  authorShareUsd?: number | null;
  imprintShareUsd?: number | null;
  /** Peor estado de las transferencias: failed | reversed | pending | sent. */
  splitStatus?: string | null;
}

/** Venta directa vista por el autor: su parte, transferida al momento a su cuenta de Stripe. */
export interface AuthorDirectShare {
  purchaseId: string;
  workId: string;
  workTitle: string;
  format: 'ebook' | 'print';
  paidAt: string | null;
  gross: number;
  net: number | null;
  percent: number | null;
  amount: number;
  status: 'pending' | 'sent' | 'failed' | 'reversed';
  error: string | null;
  imprintName: string;
}

/** La compra por el regreso de Stripe (?session_id) o por el enlace del correo (?t). Sin caché: es personal. */
export async function getWorkPurchase(by: { sessionId?: string | null; token?: string | null }): Promise<WorkPurchaseAccess | null> {
  const path = by.token
    ? `/api/public/ebook-purchases/${encodeURIComponent(by.token)}`
    : by.sessionId
      ? `/api/public/ebook-purchases/session/${encodeURIComponent(by.sessionId)}`
      : null;
  if (!path) return null;
  try {
    const res = await fetch(`${API_BASE}${path}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as WorkPurchaseAccess;
  } catch {
    return null;
  }
}

export interface PublicWorkChapter {
  workSlug: string;
  workTitle: string;
  number: number;
  title: string;
  contentHtml?: string | null;
  wordCount: number;
  prevNumber?: number | null;
  nextNumber?: number | null;
  contentNotice?: string | null;
  /** Idioma del texto que viene ("es" = el original). */
  language?: ReadingLang;
  languages?: ReadingLang[];
  translationCredit?: string | null;
  /** Título original cuando el texto viene traducido. */
  originalTitle?: string | null;
}

/** ?lang de la URL → idioma de lectura pedido (solo "en"; cualquier otra cosa es el original). */
export function readingLang(raw: string | string[] | undefined): ReadingLang {
  return (Array.isArray(raw) ? raw[0] : raw) === 'en' ? 'en' : 'es';
}

/** Sufijo de URL para leer en ese idioma. */
export function langQuery(lang: ReadingLang): string {
  return lang === 'en' ? '?lang=en' : '';
}

// ── Dashboard ───────────────────────────────────────────────────────────────────

export interface Work {
  id: string;
  title: string;
  titleEn?: string | null;
  subtitle?: string | null;
  slug: string;
  kind: WorkKind;
  status: WorkStatus;
  synopsis?: string | null;
  synopsisEn?: string | null;
  coverUrl?: string | null;
  /** Portada de la edición en inglés (sin ella, en inglés se usa coverUrl). */
  coverUrlEn?: string | null;
  year?: number | null;
  isbn?: string | null;
  /** ISBN de la edición impresa (isbn es el del ebook). */
  printIsbn?: string | null;
  imprint?: string | null;
  contentNotice?: string | null;
  buyLinks: WorkBuyLink[];
  readingAccess: ReadingAccess;
  freeFrom?: string | null;
  freeUntil?: string | null;
  featured: boolean;
  sortOrder: number;
  isDemo: boolean;
  chapterCount: number;
  wordCount: number;
  createdAt: string;
  updatedAt?: string | null;
  /** Versión de la ficha (concurrencia optimista). Se devuelve como expectedRevision al guardar. */
  revision?: number;
  /** Sello de MaalCa (por llave, con contrato activo). imprint es el texto libre para sellos de fuera. */
  imprintId?: string | null;
  imprintName?: string | null;
  /** Nombre del autor como sale en el libro (vacío = el nombre del espacio). */
  byline?: string | null;
  /** Colección del sello (la asigna el sello). */
  collectionId?: string | null;
  /** En borrador: anunciarla como "próximamente" (título y portada, sin texto). */
  announce?: boolean;
}

// ── Página literaria (autor y sello; ver LiteraryService en maalca-api) ─────────────────────────

/** Lo que el dueño edita en el panel. Los campos de sello solo se guardan si el espacio es un sello. */
export interface LiteraryProfile {
  photoUrl?: string | null;
  bio?: string | null;
  bioEn?: string | null;
  fragmentText?: string | null;
  fragmentTextEn?: string | null;
  fragmentWorkId?: string | null;
  manifesto?: string | null;
  manifestoEn?: string | null;
  submissionsText?: string | null;
  submissionsTextEn?: string | null;
  submissionsEmail?: string | null;
}

export interface ImprintCollection {
  id: string;
  name: string;
  nameEn?: string | null;
  slug: string;
  genre?: string | null;
  genreEn?: string | null;
  description?: string | null;
  descriptionEn?: string | null;
  /** #RRGGBB: lomo y tarjeta. */
  color: string;
  sortOrder: number;
  workCount: number;
}

export interface PublicLiteraryLink {
  name: string;
  slug?: string | null;
  logoUrl?: string | null;
  photoUrl?: string | null;
  workCount: number;
}

export interface PublicLiterary {
  kind: 'author' | 'imprint';
  photoUrl?: string | null;
  bio?: string | null;
  bioEn?: string | null;
  fragment?: { text?: string | null; textEn?: string | null; workTitle?: string | null; workTitleEn?: string | null; workSlug?: string | null } | null;
  manifesto?: string | null;
  manifestoEn?: string | null;
  submissionsText?: string | null;
  submissionsTextEn?: string | null;
  submissionsEmail?: string | null;
  collections: ImprintCollection[];
  /** En un sello: sus autores (contrato activo, espacio publicado). */
  authors: PublicLiteraryLink[];
  /** En un autor: los sellos con los que publica. */
  imprints: PublicLiteraryLink[];
}

/** Texto en el idioma pedido, con el español de respaldo. */
export function pick(lang: Lang, es?: string | null, en?: string | null): string | null {
  const v = lang === 'en' && en?.trim() ? en : es;
  return v?.trim() ? v : null;
}

// ── Sello editorial (ver ImprintService en maalca-api) ──────────────────────────────────────────

export type ImprintContractStatus = 'invited' | 'active' | 'declined' | 'ended';
export type ImprintRight = 'ebook' | 'print' | 'audio' | 'translation';

export const IMPRINT_RIGHTS: { value: ImprintRight; es: string; en: string }[] = [
  { value: 'ebook', es: 'Ebook', en: 'Ebook' },
  { value: 'print', es: 'Impreso', en: 'Print' },
  { value: 'audio', es: 'Audiolibro', en: 'Audiobook' },
  { value: 'translation', es: 'Traducción', en: 'Translation' },
];

export const IMPRINT_STATUS_LABELS: Record<ImprintContractStatus, { es: string; en: string }> = {
  invited: { es: 'Invitación pendiente', en: 'Invitation pending' },
  active: { es: 'Activo', en: 'Active' },
  declined: { es: 'Rechazado', en: 'Declined' },
  ended: { es: 'Terminado', en: 'Ended' },
};

// ── Ventas por canal y regalías del sello ─────────────────────────────────────
export type SaleChannel = 'direct' | 'kdp' | 'ingram' | 'lulu' | 'local' | 'other';
export type SaleFormat = 'ebook' | 'print' | 'audio';

export const SALE_CHANNELS: { value: SaleChannel; es: string; en: string }[] = [
  { value: 'direct', es: 'Venta directa (MaalCa)', en: 'Direct (MaalCa)' },
  { value: 'kdp', es: 'Amazon KDP', en: 'Amazon KDP' },
  { value: 'ingram', es: 'IngramSpark', en: 'IngramSpark' },
  { value: 'lulu', es: 'Lulu', en: 'Lulu' },
  { value: 'local', es: 'Venta en mano', en: 'In person' },
  { value: 'other', es: 'Otro', en: 'Other' },
];

export const SALE_FORMATS: { value: SaleFormat; es: string; en: string }[] = [
  { value: 'ebook', es: 'Ebook', en: 'Ebook' },
  { value: 'print', es: 'Impreso', en: 'Print' },
  { value: 'audio', es: 'Audio', en: 'Audio' },
];

export interface WorkSaleRow {
  id: string;
  workId: string;
  workTitle: string;
  authorAffiliateId: string;
  authorName: string;
  channel: SaleChannel;
  format: SaleFormat;
  period: string;
  quantity: number;
  grossAmount: number | null;
  netAmount: number;
  currency: string;
  source: 'direct' | 'manual' | 'import';
  note: string | null;
}

export interface RoyaltyLine {
  workId: string;
  workTitle: string;
  channel: SaleChannel;
  format: SaleFormat;
  quantity: number;
  netAmount: number;
  ratePercent: number;
  royalty: number;
}

export interface RoyaltyPayment {
  id: string;
  authorAffiliateId: string;
  amount: number;
  currency: string;
  paidAt: string;
  method: string | null;
  reference: string | null;
  note: string | null;
}

export interface RoyaltyStatement {
  imprintId: string;
  imprintName: string;
  authorAffiliateId: string;
  authorName: string;
  currency: string;
  rateEbookPercent: number;
  ratePrintPercent: number;
  hasContract: boolean;
  lines: RoyaltyLine[];
  accrued: number;
  paid: number;
  balance: number;
  payments: RoyaltyPayment[];
}

export interface RoyaltyWorkOption {
  workId: string;
  title: string;
  authorAffiliateId: string;
  authorName: string;
  isbn: string | null;
  printIsbn: string | null;
}

export function formatAmount(n: number, currency: string, lang: 'es' | 'en'): string {
  try {
    return new Intl.NumberFormat(lang === 'es' ? 'es-DO' : 'en-US', { style: 'currency', currency }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency}`;
  }
}

/** Invitación por correo del sello (autor sin espacio todavía). */
export interface ImprintInvitation {
  id: string;
  email: string;
  name: string | null;
  status: 'pending' | 'claimed' | 'revoked';
  royaltyEbookPercent: number;
  royaltyPrintPercent: number;
  rights: ImprintRight[];
  startsOn: string | null;
  endsOn: string | null;
  notes: string | null;
  createdAt: string;
  lastSentAt: string | null;
  claimedAt: string | null;
  contractId: string | null;
}

/** Lo que ve quien abre el enlace de la invitación (/editorial/invitacion/{token}). */
export interface PublicImprintInvitation {
  status: 'pending' | 'claimed' | 'revoked';
  imprintName: string;
  imprintSlug: string;
  imprintLogoUrl: string | null;
  invitedName: string | null;
  royaltyEbookPercent: number;
  royaltyPrintPercent: number;
  rights: ImprintRight[];
  startsOn: string | null;
  endsOn: string | null;
  notes: string | null;
  claimedAuthorSlug: string | null;
}

export interface ImprintContract {
  id: string;
  imprintId: string;
  imprintName: string;
  imprintSlug?: string | null;
  imprintLogoUrl?: string | null;
  authorId: string;
  authorName: string;
  authorSlug?: string | null;
  status: ImprintContractStatus;
  royaltyEbookPercent: number;
  royaltyPrintPercent: number;
  rights: ImprintRight[];
  startsOn?: string | null;
  endsOn?: string | null;
  notes?: string | null;
  createdAt: string;
  respondedAt?: string | null;
  endedAt?: string | null;
  /** Obras del autor que salen con este sello. */
  workCount: number;
  /** Última firma del contrato de edición. null = sin firmar. */
  signedAt?: string | null;
}

/** Firma del contrato de edición: copia exacta de lo que el autor firmó. */
export interface ImprintContractSignature {
  id: string;
  language: 'es' | 'en';
  title: string;
  body: string;
  documentHash: string;
  signedByName: string;
  signedByEmail: string | null;
  imprintSignerName: string | null;
  ip: string | null;
  signedAt: string;
}

/** Contrato de edición listo para leer (o la copia firmada, si está vigente). */
export interface ImprintContractDocument {
  contractId: string;
  status: ImprintContractStatus;
  language: 'es' | 'en';
  title: string;
  body: string;
  documentHash: string;
  imprintName: string;
  imprintLogoUrl: string | null;
  authorName: string;
  imprintSignerName: string | null;
  signature: ImprintContractSignature | null;
  history: ImprintContractSignature[];
}

export interface ImprintContractTemplate {
  title: string;
  body: string;
  titleEn: string;
  bodyEn: string;
  signerName: string | null;
  isCustom: boolean;
  tags: { key: string; labelEs: string; labelEn: string }[];
}

/** Revisora humana de una traducción (entra con enlace firmado, sin cuenta). */
export interface TranslationReviewer {
  id: string;
  name: string;
  email: string;
  status: 'active' | 'revoked';
  quotedWords: number;
  pricePer1000Usd: number | null;
  quoteUsd: number | null;
  createdAt: string;
  lastSentAt: string | null;
  lastSeenAt: string | null;
  validatedChapters: number;
  url: string;
}

export interface TranslationReviewPanel {
  language: string;
  sourceWords: number;
  chapters: number;
  pricePer1000Usd: number | null;
  quoteUsd: number | null;
  reviewers: TranslationReviewer[];
}

export interface ImprintContractTerms {
  royaltyEbookPercent: number;
  royaltyPrintPercent: number;
  rights: ImprintRight[];
  startsOn?: string | null;
  endsOn?: string | null;
  notes?: string | null;
}

export interface ImprintOption {
  id: string;
  name: string;
  slug?: string | null;
}

export interface ImprintWork {
  id: string;
  authorId: string;
  authorName: string;
  authorSlug?: string | null;
  title: string;
  subtitle?: string | null;
  slug: string;
  kind: WorkKind;
  status: WorkStatus;
  coverUrl?: string | null;
  coverUrlEn?: string | null;
  year?: number | null;
  isbn?: string | null;
  hasSynopsis: boolean;
  chapterCount: number;
  wordCount: number;
  translations: string[];
  updatedAt?: string | null;
  collectionId?: string | null;
  announce?: boolean;
}

// ── Exportar (EPUB) ─────────────────────────────────────────────────────────────

export interface WorkExportIssue {
  level: 'error' | 'warning';
  code: string;
  message: string;
}

export interface WorkExportPreflight {
  language: ReadingLang;
  languages: ReadingLang[];
  ready: boolean;
  issues: WorkExportIssue[];
  title: string;
  author: string;
  publisher?: string | null;
  isbn?: string | null;
  chapterCount: number;
  wordCount: number;
}

// ── Traducción de obras (panel del autor; ver WorkTranslationService en maalca-api) ──────────────

/** queued → generating → draft (borrador del modelo) → published (el autor la publicó) | failed. */
export type TranslationStatus = 'queued' | 'generating' | 'draft' | 'published' | 'failed';

export interface WorkTranslationSettings {
  language: string;
  brief?: string | null;
  glossary?: string | null;
  credit?: string | null;
}

export interface WorkChapterTranslationRef {
  chapterId: string;
  number: number;
  sourceTitle: string;
  sourceWordCount: number;
  /** null = nunca se pidió traducción. */
  status?: TranslationStatus | null;
  title?: string | null;
  wordCount: number;
  /** El original cambió después de traducirlo o revisarlo. */
  stale: boolean;
  reviewed: boolean;
  error?: string | null;
  costUsd: number;
  updatedAt?: string | null;
  /** Validado por la revisora humana. */
  validated?: boolean;
}

export interface WorkTranslationOverview {
  workId: string;
  workTitle: string;
  settings: WorkTranslationSettings;
  chapters: WorkChapterTranslationRef[];
  modelId?: string | null;
  /** Hay modelo activo y llave del proveedor; sin eso la cola no avanza. */
  ready: boolean;
  totalCostUsd: number;
}

export interface WorkChapterTranslationDetail {
  chapterId: string;
  number: number;
  sourceTitle: string;
  sourceHtml?: string | null;
  status?: TranslationStatus | null;
  title?: string | null;
  contentHtml?: string | null;
  stale: boolean;
  reviewed: boolean;
  error?: string | null;
  modelId?: string | null;
  costUsd: number;
  generatedAt?: string | null;
  reviewedAt?: string | null;
  publishedAt?: string | null;
  validatedAt?: string | null;
}

export interface WorkChapterRef {
  id: string;
  number: number;
  title: string;
  isSample: boolean;
  wordCount: number;
  updatedAt?: string | null;
}

export interface WorkDetail {
  work: Work;
  chapters: WorkChapterRef[];
}

export interface WorkChapter {
  id: string;
  workId: string;
  number: number;
  title: string;
  contentHtml?: string | null;
  isSample: boolean;
  wordCount: number;
}

// ── Etiquetas ───────────────────────────────────────────────────────────────────

export type Lang = 'es' | 'en';

export const WORK_KIND_LABELS: Record<WorkKind, { es: string; en: string }> = {
  novel: { es: 'novela', en: 'novel' },
  poetry: { es: 'poemario', en: 'poetry' },
  stories: { es: 'cuentos', en: 'short stories' },
  micro: { es: 'microrrelatos', en: 'flash fiction' },
  essay: { es: 'ensayo', en: 'essay' },
  chronicle: { es: 'crónica', en: 'chronicle' },
  other: { es: 'obra', en: 'work' },
};

export const READING_ACCESS_LABELS: Record<ReadingAccess, { es: string; en: string; hintEs: string; hintEn: string }> = {
  free: { es: 'Abierta', en: 'Open', hintEs: 'Todos los capítulos se leen gratis.', hintEn: 'Every chapter is free to read.' },
  sample: { es: 'Muestra', en: 'Sample', hintEs: 'Solo los capítulos marcados como muestra.', hintEn: 'Only the chapters marked as sample.' },
  members: { es: 'Miembros', en: 'Members', hintEs: 'Las muestras para todos; completa para los miembros del club.', hintEn: 'Samples for everyone; the full work for club members.' },
  closed: { es: 'Cerrada', en: 'Closed', hintEs: 'No se lee en la página: solo ficha y dónde comprarla.', hintEn: 'Not readable on the page: just the details and where to buy it.' },
};

export function kindLabel(kind: WorkKind, lang: Lang): string {
  return (WORK_KIND_LABELS[kind] ?? WORK_KIND_LABELS.other)[lang];
}

/** Portada para el idioma: en inglés, la de la edición en inglés si existe; si no, la original. */
export function workCover(w: { coverUrl?: string | null; coverUrlEn?: string | null }, lang: 'es' | 'en'): string | null {
  return (lang === 'en' && w.coverUrlEn) || w.coverUrl || null;
}

export function workTitle(w: { title: string; titleEn?: string | null }, lang: Lang): string {
  return lang === 'en' && w.titleEn ? w.titleEn : w.title;
}

export function workSynopsis(w: { synopsis?: string | null; synopsisEn?: string | null }, lang: Lang): string | null {
  return (lang === 'en' && w.synopsisEn ? w.synopsisEn : w.synopsis) ?? null;
}

/** Minutos de lectura (~220 palabras/min), mínimo 1. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / 220));
}

export function formatFreeUntil(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-DO' : 'en-US', { day: 'numeric', month: 'long' }).format(new Date(iso));
}

/** Estado de lectura en una línea, para listas. */
export function readableLabel(w: PublicWorkSummary, lang: Lang): string {
  if (w.freeUntil) {
    const date = formatFreeUntil(w.freeUntil, lang);
    return lang === 'es' ? `gratis hasta el ${date}` : `free until ${date}`;
  }
  if (w.readableNow === 'full') return lang === 'es' ? 'abierta' : 'open';
  if (w.readableNow === 'sample') return lang === 'es' ? 'muestra gratis' : 'free sample';
  return lang === 'es' ? 'solo en libro' : 'book only';
}

// ── Club de lectores ────────────────────────────────────────────────────────────

export interface PublicReaderClub {
  lettersEnabled: boolean;
  lettersPitch?: string | null;
  lettersPitchEn?: string | null;
  membershipAvailable: boolean;
  monthlyPrice?: number | null;
  currency: 'USD' | 'DOP' | string;
  benefits?: string | null;
  benefitsEn?: string | null;
}

export interface ReaderMe {
  email: string;
  name?: string | null;
  status: 'pending' | 'confirmed' | 'unsubscribed';
  lettersOptIn: boolean;
  isMember: boolean;
  membershipStatus: 'none' | 'active' | 'past_due' | 'canceled';
  membershipCurrentPeriodEnd?: string | null;
}

/** Cookie httpOnly de la sesión del lector, una por autor. La pone /[slug]/lectores/* y la lee el servidor. */
export function readerCookieName(slug: string): string {
  return `cw_reader_${slug.replace(/[^a-z0-9-]/gi, '')}`;
}

export const READER_COOKIE_MAX_AGE = 60 * 60 * 24 * 90; // igual que ReaderTokens.SessionLife en el API

export function formatMoney(amount: number, currency: string, lang: Lang): string {
  return new Intl.NumberFormat(lang === 'es' ? 'es-DO' : 'en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
}

// ── Fetchers (servidor) ─────────────────────────────────────────────────────────

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

/** Con sesión de lector la respuesta es personal: va sin caché y con X-Reader-Token. */
async function getJson<T>(path: string, tag: string, readerToken?: string | null): Promise<T | null> {
  try {
    const res = await fetch(
      `${API_BASE}${path}`,
      readerToken
        ? { headers: { 'X-Reader-Token': readerToken }, cache: 'no-store' }
        : { next: { revalidate: 60, tags: [tag] } },
    );
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch (e) {
    console.error('[creator] fetch error', path, e);
    return null;
  }
}

export function getPublicWorks(slug: string) {
  return getJson<PublicWorkSummary[]>(`/api/public/affiliates/${encodeURIComponent(slug)}/works`, `affiliate:${slug}`);
}

export function getPublicWork(slug: string, workSlug: string, readerToken?: string | null, lang: ReadingLang = 'es') {
  return getJson<PublicWork>(
    `/api/public/affiliates/${encodeURIComponent(slug)}/works/${encodeURIComponent(workSlug)}${langQuery(lang)}`,
    `affiliate:${slug}`,
    readerToken,
  );
}

export function getPublicChapter(slug: string, workSlug: string, number: number, readerToken?: string | null, lang: ReadingLang = 'es') {
  return getJson<PublicWorkChapter>(
    `/api/public/affiliates/${encodeURIComponent(slug)}/works/${encodeURIComponent(workSlug)}/chapters/${number}${langQuery(lang)}`,
    `affiliate:${slug}`,
    readerToken,
  );
}

export function getLiterary(slug: string) {
  return getJson<PublicLiterary>(`/api/public/affiliates/${encodeURIComponent(slug)}/literary`, `affiliate:${slug}`);
}

export function getReaderClub(slug: string) {
  return getJson<PublicReaderClub>(`/api/public/affiliates/${encodeURIComponent(slug)}/readers/club`, `affiliate:${slug}`);
}

export async function getReaderMe(slug: string, readerToken?: string | null): Promise<ReaderMe | null> {
  if (!readerToken) return null;
  return getJson<ReaderMe>(`/api/public/affiliates/${encodeURIComponent(slug)}/readers/me`, `affiliate:${slug}`, readerToken);
}

/** Lo mínimo del autor que necesitan la ficha de obra y el lector (barra y pie). Sale de /catalog. */
export interface CreatorAuthor {
  id: string;
  slug: string;
  name: string;
  businessType: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  description?: string | null;
  language?: string | null;
  contactEmail?: string | null;
  canales?: import('@/lib/public-contact').PublicCanal[];
}

export async function getCreatorAuthor(slug: string): Promise<CreatorAuthor | null> {
  const data = await getJson<{ pagePublished?: boolean; affiliate: CreatorAuthor }>(
    `/api/public/affiliates/${encodeURIComponent(slug)}/catalog`,
    `affiliate:${slug}`,
  );
  if (!data || data.pagePublished === false) return null;
  const bt = data.affiliate.businessType?.toLowerCase();
  return bt === 'creator' || bt === 'publisher' ? data.affiliate : null;
}
