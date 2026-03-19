import app from "./app.js";
import { env } from "./config/env.js";

function start() {
  app.listen(env.port, () => {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] Backend running on http://localhost:${env.port}`);
    console.log(`[${timestamp}] Environment: ${env.nodeEnv}`);
    console.log(`[${timestamp}] Allowed frontend origin: ${env.frontendUrl}`);
  });
}

start();
