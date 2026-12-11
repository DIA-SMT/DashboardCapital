/**
 * Las imágenes de Migue (public/migue/, ver public/migue/LEEME.md). Con un `<img>` común y no con
 * next/image (estándar DIA 05 §12). El `alt` va vacío a propósito: Migue acompaña siempre a un
 * texto que ya dice «Migue».
 */

/** La cara (retrato.webp, 192×192, con transparencia): sobre blanco, para que se vea igual en la cabecera azul. */
export function RetratoMigue({ className = "", prioridad = false }: { className?: string; prioridad?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- archivo estático de public/migue, sin el optimizador.
    <img
      src="/migue/retrato.webp"
      alt=""
      width={192}
      height={192}
      loading={prioridad ? "eager" : "lazy"}
      decoding="async"
      className={`shrink-0 rounded-full bg-white object-cover ${className}`}
    />
  );
}

/** Migue entero, de frente (cuerpo.webp, 440×938, con transparencia), para la bienvenida del chat vacío. */
export function CuerpoMigue({ className = "" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- archivo estático de public/migue, sin el optimizador.
    <img src="/migue/cuerpo.webp" alt="" width={440} height={938} loading="lazy" decoding="async" className={`shrink-0 object-contain ${className}`} />
  );
}
