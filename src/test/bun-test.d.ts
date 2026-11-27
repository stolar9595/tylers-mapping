// Minimal typing for bun's built-in test runner (full @types/bun clashes with app fetch types).
declare module "bun:test" {
  export function test(name: string, fn: () => void | Promise<void>): void;
  export function expect(value: unknown): {
    toBe(v: unknown): void;
    toBeCloseTo(v: number, digits?: number): void;
    toBeGreaterThan(v: number): void;
    toBeLessThan(v: number): void;
  };
}
