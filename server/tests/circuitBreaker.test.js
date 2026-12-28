import { describe, it, expect, vi } from "vitest";
import CircuitBreaker, {
  CIRCUIT_STATE,
  CircuitOpenError,
} from "../src/utils/circuitBreaker.js";

describe("CircuitBreaker", () => {
  it("opens after reaching failure threshold and rejects calls during cooldown", async () => {
    const transitions = [];
    const breaker = new CircuitBreaker({
      name: "test-breaker",
      failureThreshold: 2,
      resetTimeoutMs: 5000,
      onStateChange: (event) => transitions.push(event),
    });

    await expect(
      breaker.execute(() => Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");
    expect(breaker.state).toBe(CIRCUIT_STATE.CLOSED);

    await expect(
      breaker.execute(() => Promise.reject(new Error("boom2"))),
    ).rejects.toThrow("boom2");
    expect(breaker.state).toBe(CIRCUIT_STATE.OPEN);

    await expect(
      breaker.execute(() => Promise.resolve("ok")),
    ).rejects.toBeInstanceOf(CircuitOpenError);

    expect(transitions).toEqual([
      { name: "test-breaker", from: CIRCUIT_STATE.CLOSED, to: CIRCUIT_STATE.OPEN },
    ]);
  });

  it("transitions to HALF_OPEN after cooldown and closes on successful probe", async () => {
    vi.useFakeTimers();
    try {
      const breaker = new CircuitBreaker({
        name: "recovery-breaker",
        failureThreshold: 1,
        resetTimeoutMs: 1000,
      });

      await expect(
        breaker.execute(() => Promise.reject(new Error("fail"))),
      ).rejects.toThrow("fail");
      expect(breaker.state).toBe(CIRCUIT_STATE.OPEN);

      vi.advanceTimersByTime(1001);
      const result = await breaker.execute(() => Promise.resolve("recovered"));
      expect(result).toBe("recovered");
      expect(breaker.state).toBe(CIRCUIT_STATE.CLOSED);
    } finally {
      vi.useRealTimers();
    }
  });

  it("re-opens immediately if HALF_OPEN probe fails", async () => {
    vi.useFakeTimers();
    try {
      const breaker = new CircuitBreaker({
        name: "flaky-breaker",
        failureThreshold: 1,
        resetTimeoutMs: 500,
      });

      await expect(
        breaker.execute(() => Promise.reject(new Error("fail-1"))),
      ).rejects.toThrow("fail-1");
      vi.advanceTimersByTime(600);

      await expect(
        breaker.execute(() => Promise.reject(new Error("fail-2"))),
      ).rejects.toThrow("fail-2");
      expect(breaker.state).toBe(CIRCUIT_STATE.OPEN);
    } finally {
      vi.useRealTimers();
    }
  });
});
