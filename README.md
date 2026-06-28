# Editor de Planos

Editor de planos 2D en un **único archivo HTML**, sin dependencias ni servidor: se abre directo en el navegador y funciona offline.

## Características

- **Muros** con espesor real (8–30 cm), bordes oscuros + relleno gris y esquinas macizas.
- **Ambientes** con superficie automática en m².
- **Instalaciones** por capas: agua, gas, electricidad y cloaca.
- **Aberturas** con familia de símbolo en planta:
  - Puerta, puerta doble, corrediza, portón, vano/arcada, ventana, ventana balcón, ventanal.
  - Colocación con un click sobre el muro (se alinea y encaja solo, evita las esquinas).
  - Elección de **bisagra** (izq/der) y **apertura** (adentro/afuera); datos de alto y antepecho para la planilla.
- **Cotas encadenadas** en los 4 lados (tramos + total), conmutables **al eje / al filo**, con la cota exterior siempre presente. Rótulo del ancho de cada muro repetido.
- **Cómputo automático**: superficies, metros de cada instalación y planilla de aberturas.
- **Medida en vivo** al dibujar, **Deshacer** (Ctrl+Z), guardar/abrir en JSON y autoguardado.
- **Exportación a PDF** vectorial (A4 apaisado) generada sin librerías externas.

## Uso

Abrí `index.html` en cualquier navegador. No requiere instalación.

| Acción | Cómo |
|---|---|
| Dibujar muro | Herramienta *Muro* → click por vértice, `Enter`/doble-click cierra, `Esc` cancela |
| Ambiente | Herramienta *Ambiente* → arrastrar rectángulo |
| Puerta/Ventana | Elegir tipo, bisagra y apertura → click sobre el muro (o arrastrar para ancho exacto) |
| Mover/editar | Herramienta *Sel* → seleccionar; medidas editables en el panel |
| Exportar | Botón *PDF* |
