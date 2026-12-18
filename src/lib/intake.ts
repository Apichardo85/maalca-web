// Levantamientos de prospectos — tipos, plantillas y textos compartidos entre /ops/levantamientos
// (donde MaalCa arma y comparte el enlace) y /levantamiento/[token] (donde responde el prospecto).
// Las plantillas son solo el punto de partida: cada levantamiento guarda su propia copia de las
// preguntas en maalca-api y se edita desde /ops antes de enviarlo.

export type IntakeQuestionType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'email'
  | 'phone'
  | 'select'
  | 'multiselect'
  | 'yesno'
  | 'file';

export interface IntakeQuestion {
  key: string;
  label: string;
  type: IntakeQuestionType;
  section?: string;
  help?: string;
  required?: boolean;
  options?: string[];
}

export interface IntakeFile {
  path: string;
  name: string;
}

export type IntakeAnswer = string | string[] | IntakeFile[] | null;
export type IntakeAnswers = Record<string, IntakeAnswer>;

export type IntakeStatus = 'open' | 'submitted' | 'reviewed' | 'closed';
export type IntakeLanguage = 'es' | 'en';

export interface PublicIntake {
  businessName: string;
  contactName: string | null;
  title: string;
  introMessage: string | null;
  advisorName: string | null;
  advisorContact: string | null;
  language: IntakeLanguage;
  questions: IntakeQuestion[];
  answers: IntakeAnswers | null;
  status: IntakeStatus;
  lastSavedAt: string | null;
  submittedAt: string | null;
}

export interface OpsIntakeSummary {
  id: string;
  token: string;
  businessName: string;
  contactName: string | null;
  status: IntakeStatus;
  questionCount: number;
  answeredCount: number;
  createdAt: string;
  lastSavedAt: string | null;
  submittedAt: string | null;
  createdByEmail: string;
}

export interface OpsIntake extends OpsIntakeSummary {
  contactEmail: string | null;
  contactPhone: string | null;
  title: string;
  introMessage: string | null;
  advisorName: string | null;
  advisorContact: string | null;
  language: IntakeLanguage;
  questions: IntakeQuestion[];
  answers: IntakeAnswers | null;
  reviewedAt: string | null;
  notes: string | null;
}

export const QUESTION_TYPE_LABELS: Record<IntakeQuestionType, string> = {
  text: 'Texto corto',
  textarea: 'Texto largo',
  number: 'Número',
  email: 'Correo',
  phone: 'Teléfono',
  select: 'Una opción',
  multiselect: 'Varias opciones',
  yesno: 'Sí / No',
  file: 'Archivo',
};

export const STATUS_LABELS: Record<IntakeStatus, string> = {
  open: 'Esperando respuesta',
  submitted: 'Respondido',
  reviewed: 'Revisado',
  closed: 'Cerrado',
};

/** Archivos que acepta el formulario público. 4 MB: tope de cuerpo de las funciones de Vercel. */
export const INTAKE_FILE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
export const INTAKE_FILE_ACCEPT = '.jpg,.jpeg,.png,.webp,.pdf,.csv,.xls,.xlsx,.docx';
export const INTAKE_MAX_FILE_SIZE = 4 * 1024 * 1024;
export const INTAKE_MAX_FILES = 5;
/** Bucket privado: las respuestas pueden traer listas de clientes o documentos fiscales. */
export const INTAKE_BUCKET = 'intake-private';

/** Clave de pregunta a partir de su texto (minúsculas, números y _), única dentro de la lista. */
export function questionKeyFrom(label: string, taken: string[]): string {
  const base =
    label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 34) || 'pregunta';
  let key = base;
  let n = 2;
  while (taken.includes(key)) key = `${base}_${n++}`;
  return key;
}

export function hasAnswer(v: IntakeAnswer | undefined): boolean {
  if (v == null) return false;
  if (Array.isArray(v)) return v.length > 0;
  return v.trim().length > 0;
}

/** Mensaje listo para WhatsApp / correo con el enlace del levantamiento. */
export function intakeShareMessage(params: {
  link: string;
  businessName: string;
  contactName?: string | null;
  advisorName?: string | null;
  language: IntakeLanguage;
}): string {
  const { link, businessName, contactName, advisorName, language } = params;
  if (language === 'en') {
    return [
      `Hi${contactName ? ` ${contactName}` : ''}! ${advisorName ? `This is ${advisorName} from MaalCa.` : 'This is the MaalCa team.'}`,
      `To set up ${businessName}'s space we need a few details. It takes about 10 minutes, works on your phone and saves as you go:`,
      link,
    ].join('\n\n');
  }
  return [
    `¡Hola${contactName ? ` ${contactName}` : ''}! ${advisorName ? `Te escribe ${advisorName}, de MaalCa.` : 'Te escribe el equipo de MaalCa.'}`,
    `Para dejar listo el espacio de ${businessName} necesitamos algunos datos. Toma unos 10 minutos, funciona desde el celular y se guarda solo mientras avanzas:`,
    link,
  ].join('\n\n');
}

// ---------------------------------------------------------------- plantillas

export interface IntakeTemplate {
  id: string;
  name: string;
  description: string;
  /** Título que ve quien responde. Sin él, maalca-api arma "Levantamiento de {negocio} para MaalCa". */
  title?: string;
  intro: string;
  questions: IntakeQuestion[];
}

const BRAND_QUESTIONS: IntakeQuestion[] = [
  { key: 'logo', label: 'Logo del negocio', type: 'file', section: 'Tu marca', help: 'PNG o JPG, idealmente con fondo transparente. Si no tienes logo, déjalo vacío: lo resolvemos juntos.' },
  { key: 'colores_marca', label: 'Colores de tu marca', type: 'text', section: 'Tu marca', help: 'Ej.: azul y blanco. Si tienes los códigos (#045AFE), mejor.' },
  { key: 'redes_sociales', label: 'Redes sociales y página web actuales', type: 'textarea', section: 'Tu marca', help: 'Instagram, Facebook, WhatsApp Business, sitio web… un enlace por línea.' },
];

export const INTAKE_TEMPLATES: IntakeTemplate[] = [
  {
    id: 'fabrica-distribucion',
    name: 'Fábrica / distribución',
    description: 'Agua, hielo, bebidas o productos con clientes por contrato, mostrador y rutas.',
    intro:
      'Gracias por elegir MaalCa. Con estas respuestas configuramos tu sistema de punta a punta: clientes por contrato, punto de venta, facturas pendientes, gastos fijos e inventario. Puedes responder por partes; todo se guarda automáticamente.',
    questions: [
      { key: 'razon_social', label: 'Razón social', type: 'text', section: 'Tu empresa', required: true },
      { key: 'rnc', label: 'RNC', type: 'text', section: 'Tu empresa', required: true, help: 'Lo usamos para tus facturas con NCF.' },
      { key: 'direccion', label: 'Dirección de la planta', type: 'textarea', section: 'Tu empresa', required: true },
      { key: 'telefono', label: 'Teléfono principal', type: 'phone', section: 'Tu empresa', required: true },
      { key: 'correo', label: 'Correo de la empresa', type: 'email', section: 'Tu empresa' },
      { key: 'responsable', label: 'Persona responsable y su cargo', type: 'text', section: 'Tu empresa', required: true },
      ...BRAND_QUESTIONS,
      { key: 'productos', label: 'Productos y precios', type: 'textarea', section: 'Productos', required: true, help: 'Uno por línea: producto, presentación y precio. Ej.: Botellón 5 gal — RD$60.' },
      { key: 'lista_productos', label: '¿Tienes la lista en Excel o foto?', type: 'file', section: 'Productos', help: 'Opcional: súbela y la cargamos por ti.' },
      { key: 'clientes_contrato', label: '¿Cuántos clientes tienes por contrato?', type: 'number', section: 'Clientes y contratos', required: true },
      { key: 'frecuencia_entrega', label: '¿Cada cuánto les entregas?', type: 'multiselect', section: 'Clientes y contratos', options: ['Diario', 'Varias veces por semana', 'Semanal', 'Quincenal', 'Mensual', 'Por pedido'] },
      { key: 'frecuencia_cobro', label: '¿Cada cuánto les cobras?', type: 'multiselect', section: 'Clientes y contratos', options: ['Al entregar', 'Semanal', 'Quincenal', 'Mensual'] },
      { key: 'credito', label: '¿Vendes a crédito?', type: 'yesno', section: 'Clientes y contratos', required: true },
      { key: 'dias_credito', label: 'Si vendes a crédito, ¿cuántos días das para pagar?', type: 'text', section: 'Clientes y contratos' },
      { key: 'envases_retornables', label: '¿Prestas botellones u otros envases retornables?', type: 'yesno', section: 'Clientes y contratos', required: true, help: 'Si es así, llevamos el control de envases por cliente: préstamo, devolución y depósito.' },
      { key: 'deposito_envase', label: '¿Cobras depósito por envase?', type: 'yesno', section: 'Clientes y contratos' },
      { key: 'rutas', label: '¿Repartes por rutas o con camión?', type: 'yesno', section: 'Clientes y contratos', required: true },
      { key: 'cantidad_rutas', label: '¿Cuántas rutas o vehículos?', type: 'number', section: 'Clientes y contratos' },
      { key: 'lista_clientes', label: 'Lista actual de clientes', type: 'file', section: 'Clientes y contratos', help: 'Excel, PDF o fotos del cuaderno. La importamos por ti; queda en almacenamiento privado.' },
      { key: 'ncf', label: '¿Facturas con NCF?', type: 'yesno', section: 'Facturación y pagos', required: true },
      { key: 'ecf', label: '¿Estás obligado a factura electrónica (e-CF)?', type: 'select', section: 'Facturación y pagos', options: ['Sí', 'No', 'No sé'], required: true },
      { key: 'metodos_pago', label: '¿Cómo te pagan?', type: 'multiselect', section: 'Facturación y pagos', options: ['Efectivo', 'Transferencia', 'Tarjeta', 'Cheque', 'Crédito'], required: true },
      { key: 'moneda', label: 'Moneda para tu plan con MaalCa', type: 'select', section: 'Facturación y pagos', options: ['RD$', 'US$'], required: true },
      { key: 'gastos_fijos', label: 'Gastos fijos que quieres controlar', type: 'multiselect', section: 'Operación', options: ['Luz', 'Agua', 'Alquiler', 'Nómina', 'Combustible', 'Mantenimiento de equipos', 'Internet / teléfono', 'Préstamos'] },
      { key: 'usuarios', label: '¿Quiénes usarán el sistema?', type: 'multiselect', section: 'Operación', options: ['Dueño', 'Cajero', 'Despachador', 'Chofer', 'Contabilidad'], required: true },
      { key: 'cantidad_usuarios', label: '¿Cuántas personas en total?', type: 'number', section: 'Operación' },
      { key: 'internet', label: '¿Cómo es el internet en la planta?', type: 'select', section: 'Operación', options: ['Estable', 'Se cae a veces', 'Se cae seguido', 'No tenemos'], required: true },
      { key: 'datos_hoy', label: '¿Dónde llevas hoy tus datos?', type: 'multiselect', section: 'Operación', options: ['Excel', 'Cuaderno', 'Otro sistema', 'WhatsApp', 'No los llevo'], required: true },
      { key: 'comentarios', label: '¿Algo más que debamos saber?', type: 'textarea', section: 'Para terminar' },
    ],
  },
  {
    id: 'embarques',
    name: 'Embarques / envíos puerta a puerta',
    description: 'Recogida de cajas, tanques y electrodomésticos por rutas, contenedor y entrega en destino.',
    intro:
      'Con estas respuestas preparamos una demostración hecha a la medida de tu embarque: anuncio de ruta, solicitudes, recogida con conteo real, etiquetas por bulto y seguimiento hasta la entrega. Son pocas preguntas y puedes responder por partes; todo se guarda automáticamente.',
    questions: [
      { key: 'negocio', label: 'Nombre del negocio', type: 'text', section: 'Tu embarque', required: true },
      { key: 'responsable', label: 'Persona responsable y su cargo', type: 'text', section: 'Tu embarque', required: true },
      { key: 'telefono', label: 'Teléfono o WhatsApp', type: 'phone', section: 'Tu embarque', required: true },
      { key: 'oficinas', label: '¿Dónde tienen oficinas o almacenes?', type: 'textarea', section: 'Tu embarque', help: 'En Estados Unidos y en República Dominicana.' },
      ...BRAND_QUESTIONS,
      { key: 'tarifas', label: 'Tarifas por tipo de bulto', type: 'textarea', section: 'Tarifas', required: true, help: 'Uno por línea. Ej.: Caja 18x18x28 — $75. Tanque 55 gal — $110.' },
      { key: 'lista_tarifas', label: '¿Tienes la lista de precios en foto o Excel?', type: 'file', section: 'Tarifas', help: 'Opcional: súbela y la cargamos por ti.' },
      { key: 'irregulares', label: '¿Cómo cobran lo que no es caja ni tanque?', type: 'multiselect', section: 'Tarifas', options: ['Por pie cúbico', 'Por peso', 'Precio fijo por artículo', 'Se cotiza caso por caso'], help: 'Bicicletas, muebles, neveras, televisores.' },
      { key: 'zonas', label: '¿El precio cambia según el destino en RD?', type: 'yesno', section: 'Tarifas', required: true },
      { key: 'ofertas', label: '¿Qué ofertas manejan?', type: 'textarea', section: 'Tarifas', help: 'Ej.: arroz y aceite gratis con cada caja.' },
      { key: 'pedidos', label: '¿Por dónde reciben los pedidos de recogida?', type: 'multiselect', section: 'Recogida', options: ['Grupo de WhatsApp', 'WhatsApp directo', 'Llamadas', 'En la oficina', 'Redes sociales', 'Página web'], required: true },
      { key: 'armar_ruta', label: '¿Quién arma la ruta y con qué?', type: 'multiselect', section: 'Recogida', options: ['Cuaderno', 'Excel', 'WhatsApp', 'Un sistema', 'De memoria'], required: true },
      { key: 'rutas_semana', label: '¿Cuántas rutas de recogida hacen por semana?', type: 'number', section: 'Recogida' },
      { key: 'bultos_semana', label: '¿Cuántos bultos mueven por semana, más o menos?', type: 'number', section: 'Recogida' },
      { key: 'camiones', label: '¿Cuántos camiones y choferes?', type: 'number', section: 'Recogida' },
      { key: 'diferencias', label: '¿Qué tan seguido el cliente entrega algo distinto a lo que dijo?', type: 'select', section: 'Recogida', options: ['Casi siempre', 'A menudo', 'A veces', 'Casi nunca'], required: true },
      { key: 'cobro', label: '¿Dónde cobran?', type: 'multiselect', section: 'Cobro y control', options: ['En la puerta al recoger', 'En la oficina', 'En destino (RD)', 'Por adelantado'], required: true },
      { key: 'metodos_pago', label: '¿Cómo les pagan?', type: 'multiselect', section: 'Cobro y control', options: ['Efectivo', 'Zelle', 'Cash App', 'Tarjeta', 'Transferencia'] },
      { key: 'identificar', label: '¿Cómo identifican cada bulto hoy?', type: 'multiselect', section: 'Cobro y control', options: ['Marcador a mano', 'Etiqueta impresa', 'Código de barras o QR', 'Recibo en papel', 'No se identifica'], required: true },
      { key: 'perdidas', label: '¿Qué tan seguido un bulto se confunde o no aparece?', type: 'select', section: 'Cobro y control', options: ['Cada semana', 'Cada mes', 'Pocas veces al año', 'Nunca'], required: true },
      { key: 'sistema_actual', label: '¿Usan algún sistema hoy? ¿Qué les falla?', type: 'textarea', section: 'Cobro y control', help: 'Lo que más nos ayuda: qué se descuadra y cuándo.' },
      { key: 'internet', label: '¿Cómo es la señal durante las rutas y en el almacén?', type: 'select', section: 'Cobro y control', options: ['Estable', 'Se cae a veces', 'Se cae seguido', 'Sin señal en muchas zonas'], required: true },
      { key: 'entrega_rd', label: '¿Quién entrega en República Dominicana?', type: 'select', section: 'Destino', options: ['Nosotros mismos', 'Un socio local', 'Ambos', 'El cliente retira en almacén'], required: true },
      { key: 'aduanas', label: '¿Qué datos les pide aduanas por cada envío?', type: 'textarea', section: 'Destino', help: 'Ej.: cédula del destinatario, contenido declarado.' },
      { key: 'avisos', label: '¿Cómo sabe el cliente dónde va su envío?', type: 'multiselect', section: 'Destino', options: ['Nos escribe o llama', 'Le avisamos por WhatsApp', 'Tiene un enlace de seguimiento', 'No tiene forma'], required: true },
      { key: 'dolor', label: '¿Dónde sienten que pierden más tiempo o dinero?', type: 'textarea', section: 'Para terminar', required: true },
      { key: 'comentarios', label: '¿Algo más que debamos saber?', type: 'textarea', section: 'Para terminar' },
    ],
  },
  {
    id: 'basico',
    name: 'Básico (cualquier negocio)',
    description: 'Datos de empresa, marca, productos o servicios y horario.',
    intro:
      'Gracias por elegir MaalCa. Con estas respuestas dejamos listo tu espacio con tu marca. Puedes responder por partes; todo se guarda automáticamente.',
    questions: [
      { key: 'razon_social', label: 'Nombre legal del negocio', type: 'text', section: 'Tu empresa', required: true },
      { key: 'documento_fiscal', label: 'RNC / Tax ID', type: 'text', section: 'Tu empresa' },
      { key: 'direccion', label: 'Dirección', type: 'textarea', section: 'Tu empresa', required: true },
      { key: 'telefono', label: 'Teléfono', type: 'phone', section: 'Tu empresa', required: true },
      { key: 'correo', label: 'Correo', type: 'email', section: 'Tu empresa', required: true },
      ...BRAND_QUESTIONS,
      { key: 'horario', label: 'Horario de atención', type: 'textarea', section: 'Tu operación', help: 'Ej.: Lun–Vie 8:00–18:00, Sáb 9:00–13:00.' },
      { key: 'oferta', label: 'Productos o servicios principales y precios', type: 'textarea', section: 'Tu operación', required: true },
      { key: 'archivo_oferta', label: 'Menú, catálogo o lista de precios', type: 'file', section: 'Tu operación' },
      { key: 'comentarios', label: '¿Algo más que debamos saber?', type: 'textarea', section: 'Para terminar' },
    ],
  },
  {
    id: 'ntc-going-digital',
    name: 'NTC — Going Digital (English)',
    description: 'Neighborhood Transformation Center (Elmira, NY): meals, classes, volunteers, forms and reporting. Crear el levantamiento con idioma English.',
    intro:
      'Thank you for taking the time to walk us through how the Center works today. Your answers help us set up a simple digital system that fits your programs, your volunteers and the reports you send to funders. You can answer in parts; everything saves automatically.',
    questions: [
      { key: 'org_name', label: 'Organization name', type: 'text', section: 'About the Center', required: true },
      { key: 'address', label: 'Address and shared spaces', type: 'textarea', section: 'About the Center', required: true, help: 'Include any space you share with other organizations (for example Meals on Wheels at 409 William St).' },
      { key: 'phone', label: 'Main phone', type: 'phone', section: 'About the Center', required: true },
      { key: 'email', label: 'Main email', type: 'email', section: 'About the Center', required: true },
      { key: 'contact_role', label: 'Main contact and role', type: 'text', section: 'About the Center', required: true },
      { key: 'programs', label: 'Programs and services you run', type: 'textarea', section: 'About the Center', required: true, help: 'One per line: meals, classes, youth programs, pantry, lawn mowing, etc.' },
      { key: 'logo', label: 'Logo', type: 'file', section: 'Your brand', help: 'PNG or JPG, ideally with a transparent background.' },
      { key: 'brand_colors', label: 'Brand colors', type: 'text', section: 'Your brand', help: 'Example: navy and gold. Hex codes if you have them.' },
      { key: 'online_presence', label: 'Website and social media', type: 'textarea', section: 'Your brand', help: 'One link per line.' },
      { key: 'report_to', label: 'Who do you report to?', type: 'multiselect', section: 'Reporting', required: true, options: ['Food Bank', 'United Way', 'City / County', 'State', 'Foundations / donors', 'Board of directors', 'Other'] },
      { key: 'report_frequency', label: 'How often do you report?', type: 'multiselect', section: 'Reporting', required: true, options: ['Weekly', 'Monthly', 'Quarterly', 'Yearly', 'On request'] },
      { key: 'report_hardest', label: 'What is the hardest part of putting a report together?', type: 'textarea', section: 'Reporting' },
      { key: 'count_meals', label: 'How do you count meals served and people helped today?', type: 'textarea', section: 'Daily operation', required: true },
      { key: 'who_enters', label: 'Who writes the information down or enters it?', type: 'text', section: 'Daily operation', required: true },
      { key: 'data_lives', label: 'Where does your information live today?', type: 'multiselect', section: 'Daily operation', required: true, options: ['Paper forms', 'Excel / Google Sheets', 'Another system', 'Email', 'Text messages / WhatsApp', 'In people\'s heads'] },
      { key: 'forms', label: 'Forms you use and send out', type: 'file', section: 'Daily operation', help: 'Upload samples (sign-in sheets, intake forms, volunteer forms, report templates). Photos are fine.' },
      { key: 'guest_info', label: 'What information do you collect about the people you serve?', type: 'textarea', section: 'Daily operation', help: 'Name, household size, zip code, phone, etc. Do not send personal data of real people here.' },
      { key: 'mow', label: 'Do you run a lawn mowing or similar service that needs scheduling?', type: 'yesno', section: 'Daily operation' },
      { key: 'volunteers', label: 'How many volunteers and staff would use a system?', type: 'number', section: 'Team and devices', required: true },
      { key: 'devices', label: 'What devices do you have?', type: 'multiselect', section: 'Team and devices', required: true, options: ['Desktop computer', 'Laptop', 'Tablet', 'Smartphones', 'Shared computer', 'None / very few'] },
      { key: 'internet', label: 'How is the internet at the Center?', type: 'select', section: 'Team and devices', required: true, options: ['Reliable', 'Drops sometimes', 'Drops often', 'No internet'] },
      { key: 'fix_first', label: 'If we could fix one thing first, what would it be?', type: 'textarea', section: 'To finish', required: true },
      { key: 'comments', label: 'Anything else we should know?', type: 'textarea', section: 'To finish' },
    ],
  },
  {
    // Servicio de preparación del DS-160 (visa B1/B2) que se ofrece por fuera de un espacio. Pide solo
    // lo que el formulario consular necesita; antes de enviarlo se borran las preguntas que ya se tienen.
    // Seguridad y antecedentes van en una sola pregunta sí/no, a propósito: el detalle se habla en privado
    // y nunca queda escrito aquí.
    id: 'ds160-visa',
    name: 'DS-160 (visa B1/B2)',
    description: 'Datos para preparar el DS-160 de un cliente: autorización, pasaporte, viaje, familia, trabajo y documentos.',
    title: 'DS-160 (visa B1/B2) — datos que faltan',
    intro:
      'Hola. Con este formulario recojo los datos que me faltan para preparar tu DS-160 (visa de turismo o negocios B1/B2). Se guarda solo: puedes llenarlo en varias veces desde este mismo enlace. Llena solo lo que veas; si una pregunta no aplica, escribe «No aplica».\n\n' +
      'Privacidad: uso tus datos y documentos solo para preparar tu DS-160 y tu cita consular. Solo yo los veo. Los archivos se guardan en un almacenamiento privado y en tu carpeta personal de mi Drive, y los borro 90 días después de tu cita, o antes si me lo pides. No compartas por aquí contraseñas ni datos de tarjetas.\n\n' +
      'Importante: no soy una agencia del gobierno ni un abogado. La tarifa consular se paga aparte al gobierno de EE.UU. Tus respuestas deben ser verdaderas, y antes de enviarlo tú revisas y firmas el DS-160. Este enlace es personal: no lo reenvíes.',
    questions: [
      { key: 'autorizacion', label: 'Autorizo a Alejandro a usar mis datos personales y documentos solo para preparar mi DS-160 y gestionar mi cita consular, como dice la nota de privacidad de arriba. Sé que puedo pedir que los borre cuando termine el trámite.', type: 'yesno', section: '1. Autorización', required: true, help: 'Si respondes «No», no puedo preparar tu solicitud.' },
      { key: 'veracidad', label: 'Confirmo que mis respuestas serán verdaderas y completas, y que revisaré y firmaré yo mismo/a el DS-160 antes de enviarlo.', type: 'yesno', section: '1. Autorización', required: true },
      { key: 'apellidos', label: 'Apellidos, exactamente como aparecen en tu pasaporte', type: 'text', section: '2. Datos personales', required: true },
      { key: 'nombres', label: 'Nombres, exactamente como aparecen en tu pasaporte', type: 'text', section: '2. Datos personales', required: true },
      { key: 'otros_nombres', label: '¿Has usado otros nombres o apellidos (de soltera, de casada, cambios legales)? Escríbelos o pon «No».', type: 'textarea', section: '2. Datos personales', required: true },
      { key: 'sexo', label: 'Sexo (como aparece en el pasaporte)', type: 'select', section: '2. Datos personales', required: true, options: ['Femenino', 'Masculino'] },
      { key: 'estado_civil', label: 'Estado civil', type: 'select', section: '2. Datos personales', required: true, options: ['Soltero/a', 'Casado/a', 'Unión libre', 'Separado/a legalmente', 'Divorciado/a', 'Viudo/a', 'Otro'] },
      { key: 'fecha_nacimiento', label: 'Fecha de nacimiento', type: 'text', section: '2. Datos personales', required: true, help: 'Formato DD/MM/AAAA.' },
      { key: 'lugar_nacimiento', label: 'Lugar de nacimiento: ciudad, provincia o estado y país', type: 'text', section: '2. Datos personales', required: true },
      { key: 'nacionalidad', label: 'Nacionalidad (país del pasaporte)', type: 'text', section: '2. Datos personales', required: true },
      { key: 'otra_nacionalidad', label: '¿Tienes o tuviste otra nacionalidad? ¿Cuál? ¿Tienes pasaporte de ese país (número)? Si no, pon «No».', type: 'textarea', section: '2. Datos personales', required: true },
      { key: 'residencia_otro_pais', label: '¿Eres residente permanente de otro país distinto al de tu nacionalidad? ¿Cuál? Si no, pon «No».', type: 'textarea', section: '2. Datos personales' },
      { key: 'cedula', label: 'Número de cédula o documento nacional de identidad', type: 'text', section: '2. Datos personales', required: true },
      { key: 'ssn_itin', label: 'Número de Seguro Social (SSN) o ITIN de EE.UU., solo si alguna vez tuviste uno', type: 'text', section: '2. Datos personales', help: 'Si nunca tuviste, déjalo en blanco.' },
      { key: 'direccion', label: 'Dirección donde vives ahora: calle, número, sector, ciudad, provincia, código postal y país', type: 'textarea', section: '3. Dirección y contacto', required: true },
      { key: 'direccion_postal', label: 'Si recibes correo en otra dirección, escríbela. Si es la misma, pon «Igual».', type: 'textarea', section: '3. Dirección y contacto' },
      { key: 'telefono_principal', label: 'Teléfono principal (celular)', type: 'phone', section: '3. Dirección y contacto', required: true },
      { key: 'telefono_otro', label: 'Otro teléfono (casa o trabajo)', type: 'phone', section: '3. Dirección y contacto' },
      { key: 'telefonos_5_anos', label: 'Otros números que hayas usado en los últimos 5 años (uno por línea)', type: 'textarea', section: '3. Dirección y contacto' },
      { key: 'email', label: 'Correo electrónico principal', type: 'email', section: '3. Dirección y contacto', required: true },
      { key: 'emails_5_anos', label: 'Otros correos que hayas usado en los últimos 5 años (uno por línea)', type: 'textarea', section: '3. Dirección y contacto' },
      { key: 'redes_sociales', label: 'Redes sociales que usas o usaste en los últimos 5 años: plataforma y usuario (ej. Instagram @usuario). Si no tienes, pon «Ninguna».', type: 'textarea', section: '3. Dirección y contacto', required: true, help: 'El DS-160 las pide. Solo el nombre de usuario, nunca la contraseña.' },
      { key: 'pasaporte_numero', label: 'Número de pasaporte', type: 'text', section: '4. Pasaporte', required: true },
      { key: 'pasaporte_libreta', label: 'Número de libreta (book number), si tu pasaporte lo tiene', type: 'text', section: '4. Pasaporte', help: 'Muchos pasaportes no lo tienen; si no lo ves, déjalo en blanco.' },
      { key: 'pasaporte_pais_emision', label: 'País que emitió el pasaporte', type: 'text', section: '4. Pasaporte', required: true },
      { key: 'pasaporte_lugar_emision', label: 'Ciudad donde se emitió', type: 'text', section: '4. Pasaporte', required: true },
      { key: 'pasaporte_fecha_emision', label: 'Fecha de emisión', type: 'text', section: '4. Pasaporte', required: true, help: 'DD/MM/AAAA.' },
      { key: 'pasaporte_fecha_vencimiento', label: 'Fecha de vencimiento', type: 'text', section: '4. Pasaporte', required: true, help: 'DD/MM/AAAA. Conviene que siga vigente al menos 6 meses después del viaje.' },
      { key: 'pasaporte_perdido', label: '¿Alguna vez perdiste un pasaporte o te lo robaron? Si sí: número, país y qué pasó. Si no, pon «No».', type: 'textarea', section: '4. Pasaporte', required: true },
      { key: 'pasaporte_foto', label: 'Foto o escaneo de la página de datos de tu pasaporte (donde está tu foto)', type: 'file', section: '4. Pasaporte', required: true, help: 'Que se lean bien todas las letras y números, sin reflejos.' },
      { key: 'proposito', label: 'Motivo principal del viaje', type: 'select', section: '5. Tu viaje', required: true, options: ['Turismo o vacaciones (B2)', 'Visitar familiares o amigos (B2)', 'Tratamiento médico (B2)', 'Negocios, reuniones o conferencia (B1)', 'Negocios y turismo (B1/B2)', 'Otro'] },
      { key: 'proposito_detalle', label: 'Cuéntame en 1 o 2 líneas qué vas a hacer allá', type: 'textarea', section: '5. Tu viaje', required: true },
      { key: 'fecha_llegada', label: 'Fecha aproximada de llegada a EE.UU.', type: 'text', section: '5. Tu viaje', help: 'Si aún no sabes, pon el mes aproximado.' },
      { key: 'duracion', label: '¿Cuánto tiempo piensas quedarte?', type: 'text', section: '5. Tu viaje', required: true, help: 'Ej. 10 días, 3 semanas.' },
      { key: 'plan_viaje', label: 'Si ya compraste boletos: aerolínea, vuelo, fechas de ida y vuelta y ciudades que vas a visitar', type: 'textarea', section: '5. Tu viaje' },
      { key: 'direccion_eeuu', label: 'Dirección donde te vas a quedar en EE.UU. (hotel o casa): calle, ciudad, estado y código postal', type: 'textarea', section: '5. Tu viaje', required: true },
      { key: 'quien_paga', label: '¿Quién paga el viaje?', type: 'select', section: '5. Tu viaje', required: true, options: ['Yo mismo/a', 'Mi cónyuge o pareja', 'Mis padres', 'Otro familiar', 'Mi empleador', 'Otra persona u organización'] },
      { key: 'quien_paga_datos', label: 'Si paga otra persona: nombre, parentesco, teléfono, correo y dirección (o nombre de la empresa)', type: 'textarea', section: '5. Tu viaje' },
      { key: 'acompanantes', label: '¿Viajas con alguien? Nombre y parentesco de cada persona. ¿Viajan como grupo u organización? Si viajas solo/a, pon «Solo/a».', type: 'textarea', section: '5. Tu viaje', required: true },
      { key: 'estuvo_eeuu', label: '¿Has estado en EE.UU.? Si sí, tus últimas 5 visitas: fecha de llegada y cuánto tiempo estuviste. Si no, pon «No».', type: 'textarea', section: '6. Viajes y visas anteriores a EE.UU.', required: true },
      { key: 'licencia_eeuu', label: '¿Has tenido licencia de conducir de EE.UU.? Número y estado. Si no, pon «No».', type: 'textarea', section: '6. Viajes y visas anteriores a EE.UU.' },
      { key: 'visa_anterior', label: '¿Has tenido visa de EE.UU.? Si sí: tipo, número de visa (el número en rojo), fecha de emisión y dónde la sacaste. Si no, pon «No».', type: 'textarea', section: '6. Viajes y visas anteriores a EE.UU.', required: true },
      { key: 'visa_anterior_foto', label: 'Foto de tu visa anterior, si la tienes', type: 'file', section: '6. Viajes y visas anteriores a EE.UU.' },
      { key: 'visa_huellas', label: 'En esa visa, ¿te tomaron las huellas de los 10 dedos?', type: 'yesno', section: '6. Viajes y visas anteriores a EE.UU.', help: 'Déjalo en blanco si nunca tuviste visa.' },
      { key: 'visa_perdida', label: '¿Alguna visa tuya fue perdida, robada, cancelada o revocada? Explica brevemente o pon «No».', type: 'textarea', section: '6. Viajes y visas anteriores a EE.UU.' },
      { key: 'visa_negada', label: '¿Alguna vez te negaron una visa o la entrada a EE.UU., o retiraste tu solicitud en el aeropuerto o la frontera? Si sí: cuándo y de qué tipo. Si no, pon «No».', type: 'textarea', section: '6. Viajes y visas anteriores a EE.UU.', required: true },
      { key: 'peticion_inmigrante', label: '¿Alguien ha presentado una petición de residencia a tu favor (familiar, empleo, lotería de visas)? Si sí: quién y cuándo. Si no, pon «No».', type: 'textarea', section: '6. Viajes y visas anteriores a EE.UU.', required: true },
      { key: 'contacto_eeuu', label: 'Persona u organización que conoces en EE.UU. (si no conoces a nadie, el hotel): nombre, parentesco o relación, dirección, teléfono y correo', type: 'textarea', section: '7. Contacto en EE.UU.', required: true },
      { key: 'padre', label: 'Padre: nombre completo y fecha de nacimiento. ¿Vive en EE.UU.? ¿Con qué estatus (ciudadano, residente, visa, otro)?', type: 'textarea', section: '8. Familia', required: true, help: 'Si no lo conoces o falleció, indícalo.' },
      { key: 'madre', label: 'Madre: nombre completo y fecha de nacimiento. ¿Vive en EE.UU.? ¿Con qué estatus (ciudadana, residente, visa, otro)?', type: 'textarea', section: '8. Familia', required: true, help: 'Si no la conoces o falleció, indícalo.' },
      { key: 'familiares_inmediatos_eeuu', label: '¿Tienes familiares inmediatos en EE.UU. (cónyuge, prometido/a, hijos o hermanos)? Nombre, parentesco y estatus de cada uno. Si no, pon «No».', type: 'textarea', section: '8. Familia', required: true },
      { key: 'otros_familiares_eeuu', label: '¿Tienes otros familiares en EE.UU. (tíos, primos, abuelos, sobrinos)?', type: 'yesno', section: '8. Familia', required: true },
      { key: 'conyuge', label: 'Si estás casado/a o en unión libre: nombre completo de tu pareja, fecha y ciudad de nacimiento, nacionalidad y su dirección (o «misma que la mía»)', type: 'textarea', section: '8. Familia' },
      { key: 'ex_conyuge', label: 'Si estás divorciado/a o viudo/a: nombre de tu expareja, fecha de nacimiento, nacionalidad, fecha del matrimonio, fecha y país del divorcio o fallecimiento y el motivo', type: 'textarea', section: '8. Familia' },
      { key: 'ocupacion', label: 'Ocupación actual', type: 'select', section: '9. Trabajo y estudios', required: true, options: ['Empleado/a en empresa privada', 'Empleado/a público/a', 'Negocio propio o independiente', 'Estudiante', 'Ama/o de casa', 'Jubilado/a o pensionado/a', 'Desempleado/a', 'Otro'] },
      { key: 'empleo_actual', label: 'Tu trabajo o escuela actual: nombre, dirección, teléfono, desde cuándo, tu cargo y qué haces (2 o 3 líneas)', type: 'textarea', section: '9. Trabajo y estudios', required: true },
      { key: 'ingreso_mensual', label: 'Ingreso mensual aproximado (indica la moneda)', type: 'text', section: '9. Trabajo y estudios', help: 'El DS-160 lo pide si trabajas.' },
      { key: 'empleos_anteriores', label: 'Empleos de los últimos 5 años antes del actual: empresa, dirección, teléfono, cargo, nombre del supervisor, fechas y funciones', type: 'textarea', section: '9. Trabajo y estudios' },
      { key: 'estudios', label: 'Estudios de bachillerato en adelante: institución, dirección, carrera o título y fechas de inicio y fin', type: 'textarea', section: '9. Trabajo y estudios', required: true },
      { key: 'idiomas', label: 'Idiomas que hablas', type: 'text', section: '9. Trabajo y estudios', required: true },
      { key: 'paises_5_anos', label: 'Países que visitaste en los últimos 5 años, aparte de tu país y de EE.UU. Si ninguno, pon «Ninguno».', type: 'textarea', section: '9. Trabajo y estudios', required: true },
      { key: 'organizaciones', label: '¿Perteneces o has contribuido a alguna organización (profesional, social, religiosa o benéfica)? ¿Cuál?', type: 'textarea', section: '9. Trabajo y estudios' },
      { key: 'militar', label: '¿Has servido en las fuerzas armadas o la policía? País, rama, rango, especialidad y fechas. Si no, pon «No».', type: 'textarea', section: '9. Trabajo y estudios' },
      { key: 'seguridad_alguna', label: 'El DS-160 tiene preguntas de salud, antecedentes y seguridad (por ejemplo arrestos o condenas, drogas, haberte quedado más tiempo del permitido, deportaciones, problemas migratorios o entrenamiento en armas o explosivos). ¿Hay alguna que podrías tener que contestar con un «sí»?', type: 'yesno', section: '10. Preguntas de seguridad', required: true, help: 'No lo expliques aquí. Si respondes «sí», lo vemos en privado por llamada.' },
      { key: 'foto_visa', label: 'Foto tuya reciente para la visa: de frente, con fondo blanco, sin lentes ni gorra, tomada en los últimos 6 meses', type: 'file', section: '11. Foto y documentos', required: true, help: 'Si no tienes una, la tomamos juntos. Mándala lo más nítida posible, sin filtros.' },
      { key: 'cedula_foto', label: 'Foto de tu cédula por ambos lados', type: 'file', section: '11. Foto y documentos', required: true },
      { key: 'documentos_extra', label: 'Otros documentos útiles (carta de trabajo, itinerario, carta de invitación)', type: 'file', section: '11. Foto y documentos' },
      { key: 'lugar_cita', label: '¿En qué embajada o consulado de EE.UU. quieres la entrevista?', type: 'text', section: '12. Cita y comentarios', required: true },
      { key: 'cuenta_citas', label: '¿Ya tienes cuenta en el sistema de citas de visa de EE.UU.?', type: 'yesno', section: '12. Cita y comentarios', help: 'No escribas aquí tu contraseña.' },
      { key: 'comentarios', label: '¿Algo más que deba saber para tu solicitud?', type: 'textarea', section: '12. Cita y comentarios' },
    ],
  },
];

// ---------------------------------------------------------------- textos del formulario público

export const INTAKE_UI = {
  es: {
    preparedFor: 'Preparado para',
    advisor: 'Tu asesor en MaalCa',
    progress: (done: number, total: number) => `${done} de ${total} obligatorias`,
    saving: 'Guardando…',
    saved: 'Guardado',
    saveError: 'No se pudo guardar. Revisa tu conexión; reintentamos solos.',
    required: 'Obligatoria',
    yes: 'Sí',
    no: 'No',
    choose: 'Elige una opción',
    upload: 'Subir archivo',
    uploading: 'Subiendo…',
    remove: 'Quitar',
    fileHelp: 'JPG, PNG, PDF, Excel o Word · máx. 4 MB',
    submit: 'Enviar a MaalCa',
    submitting: 'Enviando…',
    missing: 'Completa las preguntas obligatorias marcadas en rojo.',
    doneTitle: '¡Listo, gracias!',
    doneBody: 'Recibimos tus respuestas. Tu asesor las revisa y te contacta con los próximos pasos.',
    closedTitle: 'Este enlace ya no está activo',
    closedBody: 'Escribe a tu asesor de MaalCa si necesitas cambiar algo.',
    privacy: 'Tus datos se usan solo para configurar tu espacio en MaalCa. Los archivos quedan en almacenamiento privado.',
    resumeHint: 'Puedes cerrar esta página y volver con el mismo enlace: tus respuestas quedan guardadas.',
  },
  en: {
    preparedFor: 'Prepared for',
    advisor: 'Your MaalCa advisor',
    progress: (done: number, total: number) => `${done} of ${total} required`,
    saving: 'Saving…',
    saved: 'Saved',
    saveError: "Couldn't save. Check your connection; we'll retry automatically.",
    required: 'Required',
    yes: 'Yes',
    no: 'No',
    choose: 'Choose an option',
    upload: 'Upload file',
    uploading: 'Uploading…',
    remove: 'Remove',
    fileHelp: 'JPG, PNG, PDF, Excel or Word · max 4 MB',
    submit: 'Send to MaalCa',
    submitting: 'Sending…',
    missing: 'Please complete the required questions marked in red.',
    doneTitle: 'All set, thank you!',
    doneBody: 'We received your answers. Your advisor will review them and reach out with next steps.',
    closedTitle: 'This link is no longer active',
    closedBody: 'Contact your MaalCa advisor if you need to change anything.',
    privacy: 'Your information is only used to set up your MaalCa space. Files are kept in private storage.',
    resumeHint: 'You can close this page and come back with the same link: your answers are saved.',
  },
};
