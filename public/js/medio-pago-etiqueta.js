/**
 * medio-pago-etiqueta.js — texto del medio de pago que se MUESTRA en «Gastos e Ingresos» (columna Origen).
 *
 * Las ventas de la web se guardan con `origen: "Webpay"` (clave interna de Anular y de las notas de crédito) aunque se
 * paguen con Oneclick o Mercado Pago. Esta función solo decide el texto visible a partir de `orden.metodoPago`
 * (campo que escribe la web); no cambia ningún dato guardado. Sin método, o con un valor desconocido, vale «Webpay»,
 * que es lo que se mostraba siempre hasta ahora.
 */
export function etiquetaMedioPago(orden) {
  const metodo = orden && typeof orden.metodoPago === 'string' ? orden.metodoPago.toLowerCase().replace(/\s+/g, '') : '';
  if (metodo.includes('oneclick')) return 'Oneclick';
  if (metodo.includes('mercadopago')) return 'Mercado Pago';
  return 'Webpay';
}
