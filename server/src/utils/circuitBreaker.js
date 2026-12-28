export const CIRCUIT_STATE = {
  CLOSED: "CLOSED",
  OPEN: "OPEN",
  HALF_OPEN: "HALF_OPEN",
};

export class CircuitOpenError extends Error {
  constructor(name, retryAfterMs) {
    super(`Circuit breaker "${name}" is OPEN. Retry after ${Math.ceil(retryAfterMs / 1000)}s`);
    this.name = "CircuitOpenError";
    this.statusCode = 503;
    this.retryAfterMs = retryAfterMs;
  }
}

export class CircuitBreaker {
  constructor({
    name = "default",
    failureThreshold = 5,
    resetTimeoutMs = 30000,
    halfOpenMaxCalls = 1,
    onStateChange = null,
  } = {}) {
    this.name = name;
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
    this.halfOpenMaxCalls = halfOpenMaxCalls;
    this.onStateChange = onStateChange;

    this.state = CIRCUIT_STATE.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.halfOpenInFlight = 0;
    this.openedAt = null;
  }

  transition(nextState) {
    if (this.state === nextState) return;
    const previous = this.state;
    this.state = nextState;
    if (typeof this.onStateChange === "function") {
      this.onStateChange({ name: this.name, from: previous, to: nextState });
    }
  }

  getRemainingCooldownMs() {
    if (this.state !== CIRCUIT_STATE.OPEN || this.openedAt === null) return 0;
    return Math.max(0, this.resetTimeoutMs - (Date.now() - this.openedAt));
  }

  async execute(operation) {
    if (this.state === CIRCUIT_STATE.OPEN) {
      const remaining = this.getRemainingCooldownMs();
      if (remaining > 0) {
        throw new CircuitOpenError(this.name, remaining);
      }
      this.transition(CIRCUIT_STATE.HALF_OPEN);
      this.halfOpenInFlight = 0;
    }

    if (
      this.state === CIRCUIT_STATE.HALF_OPEN &&
      this.halfOpenInFlight >= this.halfOpenMaxCalls
    ) {
      throw new CircuitOpenError(this.name, 1000);
    }

    if (this.state === CIRCUIT_STATE.HALF_OPEN) {
      this.halfOpenInFlight += 1;
    }

    try {
      const result = await operation();
      this.recordSuccess();
      return result;
    } catch (error) {
      this.recordFailure();
      throw error;
    } finally {
      if (this.state === CIRCUIT_STATE.HALF_OPEN) {
        this.halfOpenInFlight = Math.max(0, this.halfOpenInFlight - 1);
      }
    }
  }

  recordSuccess() {
    this.failureCount = 0;
    this.successCount += 1;
    if (this.state === CIRCUIT_STATE.HALF_OPEN) {
      this.openedAt = null;
      this.transition(CIRCUIT_STATE.CLOSED);
    }
  }

  recordFailure() {
    this.failureCount += 1;
    if (
      this.state === CIRCUIT_STATE.HALF_OPEN ||
      this.failureCount >= this.failureThreshold
    ) {
      this.openedAt = Date.now();
      this.transition(CIRCUIT_STATE.OPEN);
    }
  }

  getSnapshot() {
    return {
      name: this.name,
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      failureThreshold: this.failureThreshold,
      resetTimeoutMs: this.resetTimeoutMs,
      remainingCooldownMs: this.getRemainingCooldownMs(),
    };
  }
}

export default CircuitBreaker;
