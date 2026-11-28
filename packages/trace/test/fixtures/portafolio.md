# 900 — Veinte requisitos del portafolio (prueba de «posiblemente implementado»)

Los veinte requisitos salen de la medición de la propuesta 014 de CHERCED-WORLD: diez existen en el sitio y diez no.
El glosario hace de puente entre los términos en español y los nombres que se usan en el código.

## Glosario

- **Feed RSS** (`feed`, `rss`): Canal de suscripción a los artículos del blog.
- **Tema** (`theme`, `dark`, `light`): Esquema de color claro u oscuro de la interfaz.
- **Rutas por idioma** (`lang`, `locale`, `i18n`): Prefijo de idioma en la URL.
- **Transcribir** (`transcribe`, `whisper`, `voice`): Pasar audio a texto en el navegador.
- **Imagen Open Graph** (`opengraph`, `image`): Imagen que se muestra al compartir un enlace.
- **Paleta de comandos** (`command`, `palette`): Buscador de acciones que se abre con el teclado.
- **Reacciones** (`reactions`): Respuestas rápidas de los lectores a un artículo.
- **Moderar comentarios** (`comments`, `moderation`, `inbox`): Aprobar o rechazar comentarios desde el panel.
- **Saga** (`saga`, `compensation`): Transacción distribuida con pasos de compensación.
- **Buscadores** (`sitemap`, `robots`): Archivos para que los motores de búsqueda recorran el sitio.
- **Pago con tarjeta** (`payment`, `checkout`, `card`): Cobro en línea con tarjeta de crédito.
- **Carrito de compras** (`cart`, `shop`): Lista de productos antes de pagar.
- **Notificación a Slack** (`slack`, `notification`, `webhook`): Aviso en un canal de Slack.
- **Estadísticas de visitas** (`analytics`, `stats`, `export`): Conteo de visitas del sitio.
- **Aplicación nativa** (`ios`, `native`, `app`): App instalable desde una tienda.
- **Inicio de sesión corporativo** (`sso`, `saml`): Ingreso con la cuenta de una empresa.
- **Boletín** (`newsletter`, `subscribers`, `email`): Correo periódico a suscriptores.
- **Cita** (`booking`, `calendar`, `appointment`): Reserva de una reunión en una agenda.
- **Chat en vivo** (`chat`, `live`, `human`): Conversación en tiempo real con una persona.
- **Artículos invitados** (`guest`, `post`, `editor`): Artículos escritos por personas externas.

## Requisitos

- **T-01** El sitio DEBE publicar un feed RSS con los artículos del blog en cada idioma.
- **T-02** El visitante DEBE poder cambiar entre tema claro y tema oscuro, y la preferencia DEBE recordarse.
- **T-03** El sitio DEBE estar disponible en español e inglés con rutas por idioma.
- **T-04** El laboratorio DEBE transcribir audio en el navegador con Whisper sin enviar el audio a un servidor.
- **T-05** Cada página DEBE generar una imagen Open Graph para compartir en redes sociales.
- **T-06** El sitio DEBE ofrecer una paleta de comandos para navegar con el teclado.
- **T-07** Los lectores DEBEN poder reaccionar a un artículo del blog y el autor DEBE moderar los comentarios en un panel.
- **T-08** El sitio DEBE exponer un archivo llms.txt para que los modelos de lenguaje lean el portafolio.
- **T-09** El laboratorio DEBE simular una saga distribuida con compensaciones cuando falla un servicio.
- **T-10** El sitio DEBE generar un sitemap y un robots.txt para los buscadores.
- **T-11** El sitio DEBE permitir pagar con tarjeta de crédito una asesoría en línea.
- **T-12** El visitante DEBE poder agregar productos a un carrito de compras.
- **T-13** El panel DEBE enviar una notificación a Slack cuando llega un mensaje nuevo.
- **T-14** El autor DEBE poder exportar las estadísticas de visitas a Excel.
- **T-15** El sitio DEBE tener una aplicación nativa para iOS publicada en la App Store.
- **T-16** El inicio de sesión del panel DEBE usar SSO corporativo con SAML.
- **T-17** El sitio DEBE enviar un boletín por correo cada semana a los suscriptores.
- **T-18** El visitante DEBE poder agendar una cita en un calendario integrado.
- **T-19** El sitio DEBE ofrecer un chat en vivo atendido por una persona.
- **T-20** El blog DEBE permitir que los lectores escriban artículos invitados con editor visual.
