# Biblia de diseño MaalCa — v1

Fuente única de cómo se ve y se comporta MaalCa: panel del dueño (`/space`), panel de operaciones (`/ops`), portal del cliente, registro y home. Las tiendas públicas de cada negocio siguen esta biblia en estructura y controles; su piel (color, letra de títulos, forma de botones) la pone la plantilla del negocio.

- Aprobada por Ciriaco el 31 dic 2026 (radiografía del diseño, decisiones 1–5).
- Si una pantalla no cumple la biblia, se arregla la pantalla. Si la biblia no alcanza, se amplía la biblia en este archivo, en el mismo commit.
- Revisión antes de pasar a develop: skill `qa-diseno-dispositivos` (1440, 768 y 390 px).

## 1. Tono

MaalCa es una herramienta de trabajo con calidez dominicana. La seriedad la dan el orden y la consistencia; la calidez, el color del negocio, sus fotos y cómo hablamos. Nunca los adornos.

1. **Herramienta, no juguete.** Iconos de línea (Lucide), cero emojis en la interfaz, movimientos de 150–200 ms sin rebote ni agrandarse al pasar el ratón.
2. **Calor por contenido, no por decoración.** En la tienda mandan el color y las fotos del negocio; en el panel manda el azul de MaalCa y nada más compite.
3. **Una acción principal por vista.** Si hay dos botones azules, uno sobra.
4. **Profundidad, no hoja plana.** Tres niveles: fondo de página gris muy claro, tarjeta blanca, ventana con sombra.
5. **Densidad según dónde se usa.** Oficina (escritorio): tablas con columnas. Calle (celular, chofer, técnico): tarjetas grandes, letra de 16 px, un toque por acción.
6. **Lo mismo se ve igual en todas partes.** Un estado (Completada, Vence pronto, Por facturar) usa siempre el mismo chip y color, en cualquier módulo y tipo de negocio.
7. **Hablamos como el dueño.** Verbos claros, frases cortas, fecha y dinero en el formato de su país. La ayuda aparece cuando se pide; no tapa el trabajo.

| Sí | No |
| --- | --- |
| Icono de camión de Lucide | Emoji de camión |
| Un botón azul y los demás con borde | Negro, azul y borde compitiendo |
| Tarjeta blanca sobre fondo gris claro | Blanco sobre blanco con borde casi invisible |
| 14 px de cuerpo, 12 px solo en etiquetas | 10–12 px gris como texto principal |
| `ConfirmDialog`: "¿Anular la renta de EQ-003? No se puede deshacer." | `window.confirm()` |
| 30 dic 2026 | 12/30/2026 en una pantalla en español |

## 2. Tokens

Los tokens viven en `src/app/globals.css` (`:root` y `[data-theme="dark"]`, expuestos a Tailwind con `@theme inline`). Ninguna pantalla del panel escribe un hex, un gris de Tailwind (`gray-*`, `neutral-*`, `slate-*`) ni un tamaño en px. `src/styles/tokens/` es un sistema viejo sin uso: no se importa.

### Color

| Token (clase Tailwind) | Claro | Oscuro | Uso |
| --- | --- | --- | --- |
| `brand-primary` | #045AFE | #045AFE | Acción principal, menú activo, enlaces. Sagrado: no cambia. |
| `brand-primary-hover` | #0348CB | #1376FE | Hover y presionado del principal |
| `brand-soft` | #F2F6FE | #0F1D3D | Fondo de selección, chip informativo |
| `page` | #F5F7FA | #0B1020 | Fondo de página del panel |
| `surface` | #FFFFFF | #141B2E | Tarjetas |
| `surface-muted` | #F1F3F4 | #0F1526 | Campos, bloques dentro de tarjeta |
| `border` | #E2E6EC | #27325A | Bordes de tarjeta y tabla |
| `border-strong` | #D1D5DB | #4A5578 | Campos, separadores fuertes |
| `text-primary` | #0F1419 | #FFFFFF | Texto principal |
| `text-secondary` | #374151 | #D1D5DB | Texto secundario |
| `text-muted` | #6B7280 | #9CA3AF | Etiquetas y metadatos; nunca lectura larga |
| `success` / `success-soft` | #047857 / #E7F7EF | #34D399 / #0B2E22 | Completada, disponible, pagado |
| `warning` / `warning-soft` | #B45309 / #FEF3C7 | #FBBF24 / #3A2A07 | Vence pronto, pendiente |
| `danger` / `danger-soft` | #DC2626 / #FEE2E2 | #F87171 / #3B1212 | Vencido, error, borrar |

El oscuro usa el azul noche del kit de marca (#0B1020, #27325A, #4A5578), el mismo de las presentaciones. En la tienda pública, el color de marca lo pone el negocio (`--brand-primary` por espacio); el resto de tokens no cambia.

### Tipografía

- **DM Sans** para todo el panel, el portal, el registro y el texto de la home.
- **Oswald** solo para titulares de marketing (home, presentaciones, portadas). Nunca en texto de interfaz.
- Montos, conteos y kilómetros con cifras tabulares (`tabular-nums`).

| Rol | Tamaño / interlineado | Peso | Clase |
| --- | --- | --- | --- |
| Etiqueta | 13 / 18 en el panel (`.space-ui` sube `text-xs`), 12 / 16 fuera | 500 | `text-xs font-medium` |
| Cuerpo escritorio | 14 / 20 | 400 | `text-sm` |
| Cuerpo y campos en celular | 16 / 24 | 400 | `text-base` (iOS hace zoom en campos de menos de 16 px) |
| Título de tarjeta | 16 / 24 | 600 | `text-base font-semibold` |
| Título de sección | 20 / 28 | 600 | `text-xl font-semibold` |
| Título de página | 24 / 32 celular · 30 / 36 escritorio | 600 | `text-2xl sm:text-3xl font-semibold` |
| Display (marketing) | 40–64 | 600 | Oswald |

Prohibido en el panel: `text-[10px]`, `text-[11px]` y `text-xs` como texto de lectura (descripciones, fechas, montos).

En el panel, la clase `.space-ui` (globals.css) aplica DM Sans, sube `text-xs` a 13 px, hace que `gray-*` y `neutral-*` sean el mismo gris (y el azul noche en oscuro) y pone los campos a 16 px en celular. El código nuevo igual usa tokens o `neutral-*`, nunca `gray-*`.

### Espacio, radios, sombras, iconos y movimiento

| Grupo | Valores | Regla |
| --- | --- | --- |
| Espaciado | 4, 8, 12, 16, 24, 32, 48 px | Relleno de tarjeta 16 en celular y 24 en escritorio; 24–32 entre secciones |
| Radios | 8 · 12 · 16 · completo | 8 botones y campos (`rounded-lg`), 12 tarjetas (`rounded-xl`), 16 ventanas y hojas (`rounded-2xl`), completo solo chips y avatares |
| Sombra sm | `0 1px 2px rgba(16,24,40,.06), 0 1px 3px rgba(16,24,40,.08)` | Tarjetas sobre el fondo de página |
| Sombra md | `0 8px 24px rgba(16,24,40,.12)` | Menús desplegables y popovers |
| Sombra lg | `0 20px 48px rgba(16,24,40,.18)` | Ventanas y hojas desde abajo |
| Iconos | Lucide (`lucide-react`), trazo 1.75; 16 en texto, 20 en panel, 24 en barra inferior | Color heredado del texto. Emojis solo en contenido que escribe el negocio. |
| Movimiento | 150 ms al entrar, 120 ms al salir, sin escalas | Respetar `prefers-reduced-motion` |
| Cortes | 640 · 768 · 1024 · 1280 | Contenido del panel con ancho máximo de 1200 px |

## 3. Componentes base (`src/components/ds/`)

Ninguna pantalla nueva arma a mano un botón, una cabecera, una pestaña o una ventana. Si el componente no alcanza, se amplía el componente.

| Componente | Regla |
| --- | --- |
| `Button` | Variantes `primary` (azul), `secondary` (borde), `ghost` (texto), `danger` (rojo), `danger-outline` (borde rojo, para Eliminar o Anular que no son la acción principal). Acción dentro de un aviso ámbar: `secondary` con `border-warning/50 text-warning`. Alto 40 en escritorio, 44 en táctil. Radio 8. Uno `primary` por vista. Icono opcional a la izquierda. |
| `IconButton` | 44 × 44 en táctil, `aria-label` obligatorio. |
| `PageHeader` | Título, descripción de una línea, acción principal y acciones secundarias. En celular apila: título arriba, acción principal a lo ancho, secundarias debajo con salto de línea. Nunca desborda. |
| `Card` | `surface`, radio 12, sombra sm, relleno 16/24. |
| `Tabs` | Un solo estilo: subrayado azul. En celular se deslizan sin barra visible. |
| `SegmentedControl` | 2–4 opciones excluyentes (ES/EN, Mensual/Anual, Sin rastreo/Lote/Serie). |
| Selección | Filtros, chips y pestañas en píldora: seleccionado con `border-brand-primary bg-brand-primary/10 text-brand-primary` (nunca negro). Solo el `SegmentedControl` y los selectores grandes del chofer van rellenos en `bg-brand-primary text-white`. |
| Flechas | Reordenar y paginar con `ChevronUp/Down/Left/Right` en botón de 36 px con `aria-label`; volver con `ArrowLeft`; abrir en otra pestaña con `ExternalLink`. Nada de ↑ ↓ ← → ▾ como texto. |
| `StatusChip` | Mapa único estado → tono (success, warning, danger, info, neutral). |
| `DataList` | Columnas que se dibujan como tabla desde 1024 y como tarjetas en celular; por fila una acción visible y el resto en menú. |
| `FilterBar` | Buscador y filtros en una línea desde 768; en celular buscador y botón "Filtros" que abre una hoja. |
| `Field` | Etiqueta arriba, ayuda abajo, error con texto. Select y checkbox con el mismo estilo; 16 px en celular. |
| `Modal` / `Sheet` | Centrada en escritorio, hoja desde abajo en celular, alto máximo 90 % con desplazamiento interno. |
| `ConfirmDialog` | Dice qué pasa y si se puede deshacer; el botón repite el verbo ("Anular renta"). Reemplaza `window.confirm`. |
| `EmptyState` | Icono, una frase de qué va aquí y la acción para empezar. |
| `Help` (`ModuleIntro`) | Primera visita: caja breve; después un "?" junto al título. |
| Formato | `src/lib/format.ts`: `formatDate`, `formatDateTime`, `formatMoney`, `formatNumber` con el idioma del negocio. Prohibido `toLocaleDateString()` sin idioma. |

Estructura:

- **Navegación del panel:** una sola lista en `src/lib/space-nav.ts`, agrupada en secciones; la leen la barra lateral y el menú del celular. Agregar una página = agregarla ahí.
- **Esqueleto de tienda pública:** cabecera de controles, barra inferior y hoja de producto iguales en todas las plantillas; cada plantilla cambia solo la piel.

## 4. Responsive

Se diseña primero el celular del que trabaja en la calle; la tablet es su propio caso.

| Elemento | Escritorio ≥ 1024 | Tablet 768–1023 | Celular < 768 |
| --- | --- | --- | --- |
| Navegación | Barra lateral con secciones, plegable | Barra lateral | Menú en hoja; perfiles de calle con barra inferior |
| Barra superior | Nombre, campana, idioma, tema, perfil | Igual | Menú, nombre y campana; idioma, tema y salir dentro del menú |
| Cabecera de página | Título y acciones en una fila | Igual, con salto si no caben | Título arriba, acción principal a lo ancho |
| Listas | Tabla con columnas | Tabla con menos columnas | Tarjetas, una acción visible |
| Filtros | En línea | En línea | Botón "Filtros" |
| Formularios | Dos columnas si los campos son cortos | Una columna | Una columna, guardar fijo abajo |
| Ventanas | Centrada, 480–720 px | Centrada | Hoja desde abajo |
| Editor con vista previa | Lado a lado | Vista previa en pestaña | Vista previa en pestaña |
| Ayuda y soporte | "?" junto al título y botón flotante | Igual | En el menú, sin botón flotante |

Reglas en los tres tamaños: nada se desliza de lado salvo una fila de pestañas o categorías; zonas táctiles de 44 px; nada fijo tapa el último botón; el texto nunca se parte palabra por palabra (si pasa, la columna sobra en ese tamaño).

## 5. Pensando en PWA o app nativa

1. Reglas (estados, permisos por perfil, cálculos, formatos) en `src/lib/`, no en el componente.
2. Tokens en un solo lugar, listos para exportarse a JSON y a un tema nativo.
3. Componentes con props de intención (`variant="primary"`, `tone="danger"`), no clases sueltas.
4. Pantallas de calle sin señal primero (ruta, hoja de reparto, inspección, escaneo, ponche): cola local (`lib/offline-queue.ts`) y estado de sincronización visible.
5. Navegación por rol: el chofer ve 4 accesos, no el menú del dueño.
6. Cada registro con dirección estable (`/p/{id}`), compartible por WhatsApp hoy y abrible desde la app mañana.
7. Cámara, GPS y escáner detrás de un hook (`useBarcodeScanner` es el modelo).
8. Gestos del sistema: hojas desde abajo, atrás con gesto, zonas de 44 px.

Señales de que hace falta app nativa: GPS continuo con la pantalla apagada, escaneo masivo en almacén, o un cliente que exija estar en la tienda de apps.

## 6. Lista de revisión (la usa `qa-diseno-dispositivos`)

Medible, en 1440, 768 y 390 px:

- [ ] `document.documentElement.scrollWidth` ≤ ancho de la ventana (sin desborde lateral).
- [ ] Controles táctiles ≥ 44 px de alto en celular.
- [ ] Texto de lectura ≥ 14 px (16 px en campos del celular).
- [ ] Contraste ≥ 4.5:1 en texto normal.
- [ ] Fechas y dinero en el idioma del negocio.
- [ ] Sin emojis en la interfaz; iconos de Lucide.
- [ ] Sin hex ni grises directos en el código nuevo; solo tokens.
- [ ] Sin `window.confirm` / `alert`.
- [ ] Un solo botón `primary` por vista.

Juicio:

- [ ] Jerarquía clara en 3 segundos: qué es la pantalla y qué hago aquí.
- [ ] Consistente con los demás módulos (mismos componentes, mismos chips).
- [ ] Tono: ni juego ni hoja de papel.
