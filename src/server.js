import app from "./app.js";
import { env } from "./config/env.js";

function start() {
  app.listen(env.port, () => {
    console.log(`Backend running on http://localhost:${env.port}`);
  });
}

start();
