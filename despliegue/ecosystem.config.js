// pm2 para el tablero en la VPS. preparar-servidor.sh lo copia a /srv/tablero-capital/ecosystem.config.js.
module.exports = {
  apps: [
    {
      name: "tablero-capital",
      cwd: "/srv/tablero-capital/actual",
      script: "node_modules/next/dist/bin/next",
      // -H 127.0.0.1: sin eso next escucha en todas las interfaces. Se entra solo por nginx.
      args: "start -p 3028 -H 127.0.0.1",
      env: { NODE_ENV: "production" },
      max_memory_restart: "700M",
      error_file: "/srv/tablero-capital/registros/error.log",
      out_file: "/srv/tablero-capital/registros/salida.log",
    },
  ],
};
