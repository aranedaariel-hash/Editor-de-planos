# PlanoPro — Ideas de features y UX

Priorizadas por relación valor/esfuerzo. Primero los quick wins, después las grandes.
Criterio general: PlanoPro no es un CAD; cada feature tiene que hacer el plano **más rápido de dibujar o más lindo de entregar**, no más "profesional de configurar".

---

## Quick wins (alto valor, esfuerzo bajo)

### 1. Canvas en modo oscuro (el pendiente estrella)
- **Qué es**: tokens oscuros para el canvas (`--cv-*`): fondo grafito, grilla en dos pesos apenas visibles, muros claros invertidos (`--wall` ya existe), cotas en verde menta más luminoso, velos de ambiente al 2–4% de blanco.
- **Por qué suma**: hoy el modo oscuro es "a medias" y el destello del papel claro rompe la experiencia nocturna. Es la mejora visual más visible con menos código: son solo tokens + un par de colores derivados.
- **Dificultad**: **baja**. Ver `direccion-1.html` como spec de colores.

### 2. Medida viva al dibujar
- **Qué es**: pill flotante junto al cursor con la longitud del muro en curso (`4.90 m`) y, si el ángulo no es 0/90°, el ángulo. Escribir un número mientras se dibuja fija esa longitud exacta (como SketchUp).
- **Por qué suma**: elimina el ciclo "dibujo → mido → corrijo". La mitad ya existe (el motor conoce la longitud); es mostrarla y escuchar el teclado.
- **Dificultad**: baja (pill) / media (entrada numérica).

### 3. Acotado automático de un ambiente
- **Qué es**: botón "Acotar ambiente" en Propiedades: genera la cadena de cotas de los lados del ambiente seleccionado de un click.
- **Por qué suma**: acotar a mano es la tarea más repetitiva; los vértices ya están en el modelo.
- **Dificultad**: baja.

### 4. Duplicar + rotar 90° con teclado
- **Qué es**: `Ctrl+D` duplica selección desplazada 25 cm; `R` rota artefactos de a 90°; flechas mueven de a un paso de grilla.
- **Por qué suma**: amueblar un plano son 30 clicks que podrían ser 8.
- **Dificultad**: baja.

### 5. Exportar imagen PNG/SVG
- **Qué es**: además de PDF, "Exportar imagen" (PNG a 2x para WhatsApp/mail, SVG para editar afuera). El canvas ya es SVG: serializar + rasterizar en un `<canvas>`.
- **Por qué suma**: el PDF es formal; la mayoría de los intercambios reales son "pasame una foto del plano".
- **Dificultad**: baja.

### 6. Norte + escala como objetos del plano
- **Qué es**: símbolo de norte rotable y chip de escala que se imprimen en el PDF (hoy la escala es solo un dato). Se colocan como un artefacto más.
- **Por qué suma**: dos símbolos que hacen que cualquier plano "parezca de arquitecto".
- **Dificultad**: baja.

### 7. Empty state con onboarding
- **Qué es**: canvas vacío con 3 tarjetas: "Dibujá tu primer muro (M)", "Empezá con una plantilla", "Abrir ejemplo". Desaparecen al primer trazo.
- **Por qué suma**: hoy el primer minuto es una hoja en blanco; esto convierte curiosos en usuarios.
- **Dificultad**: baja.

---

## Medianas (alto valor, esfuerzo medio)

### 8. Plantillas de ambientes
- **Qué es**: familia "Plantillas" en la Biblioteca: Baño 2×2, Cocina lineal, Dormitorio 3×3.5, Monoambiente... Cada una trae muros + aberturas + artefactos ya ubicados; se estampa y se ajusta.
- **Por qué suma**: es el atajo más grande posible para el usuario no técnico: un plano habitable en 5 minutos.
- **Dificultad**: media (formato de "bloque" reutilizable; la UI ya existe en la Biblioteca).

### 9. Medición libre (cinta métrica)
- **Qué es**: herramienta que mide entre dos puntos cualquiera con snap, sin crear cota; `Shift` la convierte en cota permanente. (Mock en `direccion-2.html`.)
- **Por qué suma**: "¿entra la cama acá?" es la pregunta más frecuente frente a un plano.
- **Dificultad**: media-baja (reutiliza snap + render de cotas).

### 10. Vista Lámina (previsualización del PDF)
- **Qué es**: toggle "Editor / Lámina": hoja con margen y rótulo (obra, comitente, escala, fecha, lámina) sobre mesa oscura. El rótulo se edita desde "Datos del plano". (Mock en `direccion-3.html`.)
- **Por qué suma**: cierra el ciclo "lo que ves es lo que exportás" y el rótulo es LO que distingue un plano serio de un dibujito.
- **Dificultad**: media (layout de hoja + composición en el export existente).

### 11. Cómputo por ambiente + export CSV
- **Qué es**: en Cómputo, expandir cada ambiente: superficie, perímetro, aberturas que lo tocan, artefactos que contiene. Botón "Exportar CSV" para presupuestar en planilla.
- **Por qué suma**: convierte el cómputo de "dato curioso" en herramienta de presupuesto real.
- **Dificultad**: media (la geometría ya está; es agrupar y serializar).

### 12. Capas con opacidad y bloqueo
- **Qué es**: en cada fila de capa, además del ojo: candado (no seleccionable) y slider de opacidad. Caso típico: instalaciones al 40% mientras se dibuja arquitectura.
- **Por qué suma**: en cuanto un plano tiene 4 instalaciones, se vuelve ruido; atenuar sin ocultar es el punto medio que falta.
- **Dificultad**: media-baja.

### 13. Guías y alineación inteligente
- **Qué es**: al mover/dibujar, líneas punteadas cuando el punto queda alineado con vértices existentes (extensión de aristas, mismos X/Y), estilo Figma.
- **Por qué suma**: los planos reales son ortogonales y alineados; esto lo hace pasar naturalmente sin pensar.
- **Dificultad**: media.

### 14. Texto libre y notas en el plano
- **Qué es**: herramienta Texto (IBM Plex Mono, 3 tamaños) para notas: "a demoler", "estufa a instalar", nombres personalizados.
- **Por qué suma**: todo plano real tiene anotaciones; hoy no hay forma de escribirlas.
- **Dificultad**: media-baja.

---

## Grandes (transformadoras, esfuerzo alto)

### 15. Muros paramétricos editables por cota
- **Qué es**: click en una cota → editás el número → el muro se estira/contrae arrastrando lo conectado.
- **Por qué suma**: es EL gesto que separa un editor de dibujo de un editor de planos; "el plano obedece a los números".
- **Dificultad**: alta (grafo de restricciones simplificado).

### 16. Historial visual de versiones
- **Qué es**: snapshots automáticos con miniatura (cada N minutos y en hitos); panel para volver a cualquiera. Persistencia en IndexedDB, todo offline.
- **Por qué suma**: red de seguridad emocional: la gente experimenta más cuando sabe que puede volver.
- **Dificultad**: alta (miniaturas + almacenamiento y poda).

### 17. Multi-planta (PB / PA)
- **Qué es**: pestañas de plantas por proyecto; la planta inferior se ve como "fantasma" al 15% para alinear muros portantes. Export PDF multipágina.
- **Por qué suma**: destranca la mitad de las viviendas reales (dúplex, ampliaciones en altura).
- **Dificultad**: alta (modelo de documento + UI + export).

### 18. Modo presentación con relleno de pisos
- **Qué es**: toggle "Presentación": hatch/textura sutil por ambiente (cerámica, madera, césped en exteriores), muros con sombra, sin grilla ni cotas de trabajo. Para mostrar al cliente/familia.
- **Por qué suma**: un plano "lindo para mostrar" es lo que se comparte y lo que hace que el proyecto se apruebe en la mesa familiar.
- **Dificultad**: alta-media (patrones SVG por ambiente + estado de vista).

---

## Descartadas conscientemente (para mantener el foco "no-CAD")
- Muros curvos, arcos de circunferencia — complejidad geométrica desproporcionada.
- Vista 3D — cambia el producto por completo.
- Cotas con tolerancias/estilos múltiples — sobre-ingeniería para el público objetivo.
