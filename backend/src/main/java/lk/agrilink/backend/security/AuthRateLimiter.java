package lk.agrilink.backend.security;

import java.util.HashMap;
import java.util.Map;
import java.util.function.LongSupplier;

/**
 * Bounded, single-instance fixed-window request limiter. Uses server-observed client
 * address plus endpoint; forwarded headers must be sanitized at a trusted proxy.
 */
public final class AuthRateLimiter {
    private record Key(String address, String endpoint) {}
    private record Window(long endsAt, int count) {}
    public record Decision(boolean allowed, long retryAfterSeconds) {}

    private final Map<Key, Window> windows = new HashMap<>();
    private final long windowMillis;
    private final int maxKeys;
    private final LongSupplier time;

    public AuthRateLimiter(long windowSeconds, int maxKeys, LongSupplier time) {
        if (windowSeconds < 1 || windowSeconds > 3600 || maxKeys < 1 || maxKeys > 100_000)
            throw new IllegalArgumentException("Invalid authentication limiter settings");
        this.windowMillis = windowSeconds * 1000;
        this.maxKeys = maxKeys;
        this.time = time;
    }

    public synchronized Decision acquire(String address, String endpoint, int limit) {
        if (limit < 1) throw new IllegalArgumentException("Authentication rate limit must be positive");
        long now = time.getAsLong();
        Key key = new Key(address, endpoint);
        Window current = windows.get(key);
        if (current == null || current.endsAt() <= now) {
            windows.remove(key);
            if (windows.size() >= maxKeys) {
                windows.entrySet().removeIf(e -> e.getValue().endsAt() <= now);
                if (windows.size() >= maxKeys)
                    return new Decision(false, seconds(windowMillis));
            }
            windows.put(key, new Window(now + windowMillis, 1));
            return new Decision(true, 0);
        }
        if (current.count() >= limit)
            return new Decision(false, seconds(current.endsAt() - now));
        windows.put(key, new Window(current.endsAt(), current.count() + 1));
        return new Decision(true, 0);
    }
    private static long seconds(long milliseconds) {
        return Math.max(1, (milliseconds + 999) / 1000);
    }
}
