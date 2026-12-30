// Ejemplos ("placeholder") del formulario de producto, por tipo de negocio y, en Tienda, por plantilla.
// Regla: ejemplos genéricos del rubro, nunca el nombre de un cliente real. Un tipo nuevo cae en DEFAULT.
export interface Pair { es: string; en: string }

export interface CatalogExamples {
  name: Pair;
  category: Pair;
  brand: Pair;
  variantGroup: Pair;
  variantLabel: Pair;
  specLabel: Pair;
  specValue: Pair;
  documentName: Pair;
}

const GENERIC: Omit<CatalogExamples, 'name' | 'category'> = {
  brand: { es: 'Ej. Marca del fabricante', en: 'E.g. Manufacturer brand' },
  variantGroup: { es: 'Ej. Nombre del producto sin tamaño', en: 'E.g. Product name without size' },
  variantLabel: { es: 'Ej. Tamaño o presentación', en: 'E.g. Size or pack' },
  specLabel: { es: 'Característica (ej. Material)', en: 'Attribute (e.g. Material)' },
  specValue: { es: 'Valor (ej. Acero inoxidable)', en: 'Value (e.g. Stainless steel)' },
  documentName: { es: 'Ej. Ficha técnica del fabricante', en: "E.g. Manufacturer's datasheet" },
};

const DEFAULT: CatalogExamples = {
  ...GENERIC,
  name: { es: 'Ej. Nombre del producto o servicio', en: 'E.g. Product or service name' },
  category: { es: 'Ej. General', en: 'E.g. General' },
};

const BY_TYPE: Record<string, Partial<CatalogExamples>> = {
  Restaurant: { name: { es: 'Ej. Mofongo con camarones', en: 'E.g. Shrimp mofongo' }, category: { es: 'Ej. Platos fuertes', en: 'E.g. Main dishes' } },
  Barber: { name: { es: 'Ej. Corte de cabello', en: 'E.g. Haircut' }, category: { es: 'Ej. Cortes', en: 'E.g. Haircuts' } },
  Service: { name: { es: 'Ej. Consulta inicial', en: 'E.g. Initial consultation' }, category: { es: 'Ej. Consultas', en: 'E.g. Consultations' } },
  Professional: { name: { es: 'Ej. Asesoría de una hora', en: 'E.g. One-hour advisory' }, category: { es: 'Ej. Asesorías', en: 'E.g. Advisory' } },
  Creator: { name: { es: 'Ej. Curso en video', en: 'E.g. Video course' }, category: { es: 'Ej. Cursos', en: 'E.g. Courses' } },
  Publisher: { name: { es: 'Ej. Libro de bolsillo', en: 'E.g. Paperback book' }, category: { es: 'Ej. Libros', en: 'E.g. Books' } },
  Community: { name: { es: 'Ej. Taller para jóvenes', en: 'E.g. Youth workshop' }, category: { es: 'Ej. Talleres', en: 'E.g. Workshops' } },
  Dealer: { name: { es: 'Ej. Sedán 2020 automático', en: 'E.g. 2020 automatic sedan' }, category: { es: 'Ej. Sedanes', en: 'E.g. Sedans' } },
  Embarque: { name: { es: 'Ej. Caja mediana', en: 'E.g. Medium box' }, category: { es: 'Ej. Cajas', en: 'E.g. Boxes' } },
};

// Tienda: la plantilla dice qué vende. Boutique = pocos productos de marca; Distribuidor = catálogo grande y mayoreo.
const RETAIL_BOUTIQUE: Partial<CatalogExamples> = {
  name: { es: 'Ej. Aretes de plata 925', en: 'E.g. 925 silver earrings' },
  category: { es: 'Ej. Accesorios', en: 'E.g. Accessories' },
  variantGroup: { es: 'Ej. Camiseta básica', en: 'E.g. Basic T-shirt' },
  variantLabel: { es: 'Ej. Talla M', en: 'E.g. Size M' },
  specLabel: { es: 'Característica (ej. Material)', en: 'Attribute (e.g. Material)' },
  specValue: { es: 'Valor (ej. Algodón 100 %)', en: 'Value (e.g. 100% cotton)' },
};
const RETAIL_DISTRIBUTOR: Partial<CatalogExamples> = {
  name: { es: 'Ej. Guantes de nitrilo, caja de 100', en: 'E.g. Nitrile gloves, box of 100' },
  category: { es: 'Ej. Desechables', en: 'E.g. Disposables' },
  variantGroup: { es: 'Ej. Guantes de nitrilo', en: 'E.g. Nitrile gloves' },
  variantLabel: { es: 'Ej. Talla M', en: 'E.g. Size M' },
  specLabel: { es: 'Característica (ej. Presentación)', en: 'Attribute (e.g. Pack size)' },
  specValue: { es: 'Valor (ej. Caja de 100 unidades)', en: 'Value (e.g. Box of 100)' },
};

/** businessType llega en PascalCase del API ("Retail"); storeLayout "boutique" | "marketplace". */
export function catalogExamples(businessType: string | null | undefined, storeLayout?: string | null): CatalogExamples {
  const byType = businessType === 'Retail'
    ? (storeLayout === 'marketplace' ? RETAIL_DISTRIBUTOR : RETAIL_BOUTIQUE)
    : (businessType ? BY_TYPE[businessType] : undefined) ?? {};
  return { ...DEFAULT, ...byType };
}

/** Categorías que el negocio ya usa, sin repetir (ignora mayúsculas y espacios), en orden alfabético. */
export function existingCategories(items: { category?: string | null }[] | null | undefined): string[] {
  const seen = new Map<string, string>();
  for (const it of items ?? []) {
    const c = it.category?.trim();
    if (c && !seen.has(c.toLocaleLowerCase())) seen.set(c.toLocaleLowerCase(), c);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'es'));
}
