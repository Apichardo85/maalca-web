'use client';
// Ficha técnica + documentos de un producto (Retail). Lo usan las dos plantillas de tienda
// (Boutique y Distribuidor) dentro de la ficha del producto, con los colores de cada una.
import { documentKindLabel, type ProductDocument, type ProductSpec } from '@/lib/commerce';

interface Props {
  specs?: ProductSpec[] | null;
  documents?: ProductDocument[] | null;
  language: 'es' | 'en';
  getText: (es: string, en: string) => string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  accentText: string;
}

export function ProductSpecsAndDocs({ specs, documents, language, getText, textColor, mutedColor, borderColor, accentText }: Props) {
  const rows = (specs ?? []).filter((s) => s.label?.trim() && s.value?.trim());
  const docs = [...(documents ?? [])].filter((d) => d.isPublic && /^https:\/\//i.test(d.url)).sort((a, b) => a.sortOrder - b.sortOrder);
  if (rows.length === 0 && docs.length === 0) return null;

  return (
    <div style={{ marginTop: 14 }}>
      {rows.length > 0 && (
        <>
          <p style={{ margin: '0 0 6px', fontSize: 12, fontWeight: 700, color: textColor }}>{getText('Ficha técnica', 'Specifications')}</p>
          <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)', borderTop: `1px solid ${borderColor}` }}>
            {rows.map((r, i) => (
              <div key={i} style={{ display: 'contents' }}>
                <dt style={{ padding: '6px 8px 6px 0', fontSize: 12, color: mutedColor, borderBottom: `1px solid ${borderColor}` }}>
                  {language === 'en' && r.labelEn?.trim() ? r.labelEn : r.label}
                </dt>
                <dd style={{ margin: 0, padding: '6px 0', fontSize: 12, color: textColor, borderBottom: `1px solid ${borderColor}`, overflowWrap: 'anywhere' }}>
                  {language === 'en' && r.valueEn?.trim() ? r.valueEn : r.value}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {docs.length > 0 && (
        <>
          <p style={{ margin: rows.length > 0 ? '14px 0 6px' : '0 0 6px', fontSize: 12, fontWeight: 700, color: textColor }}>
            {getText('Documentos', 'Documents')}
          </p>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {docs.map((d) => {
              const expired = !!d.expiresAt && new Date(`${d.expiresAt}T23:59:59`) < new Date();
              return (
                <li key={d.id}>
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '8px 10px', borderRadius: 10,
                      border: `1px solid ${borderColor}`, color: textColor, textDecoration: 'none', fontSize: 13,
                    }}
                  >
                    <span aria-hidden>📄</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {language === 'en' && d.nameEn?.trim() ? d.nameEn : d.name}
                      </span>
                      <span style={{ display: 'block', fontSize: 11, color: expired ? '#b91c1c' : mutedColor }}>
                        {documentKindLabel(d.kind, getText)}
                        {d.expiresAt && ` · ${expired ? getText('venció', 'expired') : getText('vence', 'expires')} ${d.expiresAt}`}
                      </span>
                    </span>
                    <span aria-hidden style={{ color: accentText, fontWeight: 700 }}>↗</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
