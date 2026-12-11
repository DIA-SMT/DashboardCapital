# Migue: las imágenes

Migue es el asistente con IA de los sistemas municipales (estándar DIA 05). Las imágenes del
tablero son las de Migue para el tablero de la Dirección de IA (organizacionDIA), sin fondo:

| Archivo | Origen en organizacionDIA | Medida | SHA-256 |
|---|---|---|---|
| `retrato.webp` | `public/migue/avatar-dia.webp` | 192×192, con transparencia | `7f804127ac2dcd88959f6f5d4bf85bbbcf495377746d405ab3f901a2084de3af` |
| `cuerpo.webp` | `public/migue/dashboard-dia/0.webp` | 440×938, con transparencia | `3c3593b61a20cebdb4ff1a53c41ea05d25d258e75c6b3f999c0d0d844dc38038` |

Los usan `src/features/migue/components/retrato-migue.tsx` (`RetratoMigue` y `CuerpoMigue`). Si se
cambia algún archivo, se mantienen las medidas: los componentes declaran `width` y `height`. Se
sirven con un `<img>` común, sin el optimizador de Next.
