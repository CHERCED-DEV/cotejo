# 999 — Spec de prueba para la Action

## Qué hace

Sirve para que un PR de prueba en este repo muestre las anotaciones de Cotejo.

## Requisitos

- **FR-99901** La sesión del vendedor en el carrito DEBE expirar tras 15 minutos de inactividad.
- **FR-99902** El comprador DEBE poder descargar su factura en PDF desde el portal web.
- **FR-99903** La sesión del vendedor en el carrito DEBE expirar tras 30 minutos de inactividad.
- **FR-99904** El comprador NO DEBE poder descargar su factura en PDF desde el portal web.

## Criterios de éxito

- **SC-99901** La descarga de la factura tarda 2 s o menos.
- **SC-99902** La sesión expira a la hora exacta que fija el requisito, con 1 s de tolerancia.

## No incluye

- Pagos.

## Preguntas abiertas

| ID | Pregunta | Por defecto |
|---|---|---|
| P-99901 | ¿La sesión se extiende con actividad? | Sí |
