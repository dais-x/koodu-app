package com.koodu.farm;

/** Persisted attempts are checked against Android's monotonic clock by AppLockStore. */
final class LockAttemptPolicy {
    static long delayMillis(int failures) {
        if (failures < 5) return 0;
        return Math.min(300_000L, 30_000L << Math.min(failures - 5, 4));
    }
}
