const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const REDACTED_KEYS = new Set([
  "password",
  "authorization",
  "token",
  "accesstoken",
  "refreshtoken",
  "apikey",
  "api_key",
  "secret",
  "signature",
  "cookie",
]);

const activeLevel = () => {
  const configured = (process.env.LOG_LEVEL || "info").toLowerCase();
  return LEVELS[configured] ?? LEVELS.info;
};

const redact = (value, seen = new WeakSet()) => {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: process.env.NODE_ENV === "production" ? undefined : value.stack,
    };
  }
  if (seen.has(value)) {
    return "[Circular]";
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redact(item, seen));
  }

  const sanitized = {};
  for (const [key, entry] of Object.entries(value)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      sanitized[key] = "[REDACTED]";
    } else {
      sanitized[key] = redact(entry, seen);
    }
  }
  return sanitized;
};

const emit = (level, message, meta = {}) => {
  if (LEVELS[level] < activeLevel()) {
    return;
  }

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: process.env.SERVICE_NAME || "codesense-api",
    message,
    ...redact(meta),
  };

  const line = JSON.stringify(entry);
  if (level === "error") {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
};

export const logger = {
  debug: (message, meta) => emit("debug", message, meta),
  info: (message, meta) => emit("info", message, meta),
  warn: (message, meta) => emit("warn", message, meta),
  error: (message, meta) => emit("error", message, meta),
  child: (baseMeta = {}) => ({
    debug: (message, meta) => emit("debug", message, { ...baseMeta, ...meta }),
    info: (message, meta) => emit("info", message, { ...baseMeta, ...meta }),
    warn: (message, meta) => emit("warn", message, { ...baseMeta, ...meta }),
    error: (message, meta) => emit("error", message, { ...baseMeta, ...meta }),
  }),
};

export default logger;
