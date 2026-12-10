# 998 — Demo: una spec con dos contradicciones sembradas

## Qué hace

Existe para que el PR de demostración muestre cómo anota la Action dos requisitos que chocan. No describe un producto real.

## Requisitos

- **FR-99801** La sesión del vendedor en el carrito DEBE expirar tras 15 minutos de inactividad.
- **FR-99802** El comprador DEBE poder descargar su factura en PDF desde el portal web.
- **FR-99803** La sesión del vendedor en el carrito DEBE expirar tras 30 minutos de inactividad.
- **FR-99804** El comprador NO DEBE poder descargar su factura en PDF desde el portal web.

## Criterios de éxito

- **SC-99801** La descarga de la factura tarda 2 s o menos.
- **SC-99802** La sesión expira a la hora que fija el requisito, con 1 s de tolerancia.

## No incluye

- Pagos.

## Preguntas abiertas

| ID | Pregunta | Por defecto |
|---|---|---|
| P-99801 | ¿La sesión se extiende con actividad? | Sí |
