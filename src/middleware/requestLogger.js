function shouldLog(pathname) {
  return pathname !== "/api/health";
}

export function requestLogger(req, res, next) {
  const startedAt = process.hrtime.bigint();

  res.on("finish", () => {
    if (!shouldLog(req.originalUrl || req.url || "")) {
      return;
    }

    const endedAt = process.hrtime.bigint();
    const durationMs = Number(endedAt - startedAt) / 1_000_000;
    const userId = req.user?.id || "anonymous";
    const timestamp = new Date().toISOString();

    console.log(
      `[${timestamp}] ${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs.toFixed(1)}ms user=${userId}`
    );
  });

  next();
}
