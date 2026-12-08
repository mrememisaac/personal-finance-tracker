// Vitest global setup for DOM polyfills and mocks
// jest-dom matchers (toBeInTheDocument, toHaveClass, …) must be registered in the
// file that vite.config.ts loads via `setupFiles` — that is this one, not src/test/setup.ts.
import '@testing-library/jest-dom';

// jsdom does not implement matchMedia, but AccessibilityProvider, the animation
// utilities and the reduced-motion/contrast helpers all call it. Without this the
// provider throws during render and the ErrorBoundary swallows the whole tree.
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    window.matchMedia = ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
}

// Polyfill URL.createObjectURL used in tests
if (typeof (globalThis as any).URL === 'undefined') {
    (globalThis as any).URL = {};
}
if (typeof (globalThis as any).URL.createObjectURL === 'undefined') {
    (globalThis as any).URL.createObjectURL = () => 'blob:fake-url';
}

// Mock localStorage if not present (some test environments stub it)
const globalAny: any = globalThis;
if (!globalAny.localStorage) {
    let store: Record<string, string> = {};
    globalAny.localStorage = {
        getItem(key: string) { return store[key] ?? null; },
        setItem(key: string, value: string) { store[key] = String(value); },
        removeItem(key: string) { delete store[key]; },
        clear() { store = {}; }
    };
}

// Basic console polyfills for tests that expect them
if (!globalAny.crypto) {
    globalAny.crypto = { getRandomValues: (arr: Uint8Array) => arr.fill(42) };
}
