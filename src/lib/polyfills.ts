// Polyfills for ES2024+ APIs used by pdfjs-dist v6 in older browser engines.

const promiseCtor = Promise as unknown as Record<string, unknown>;
if (typeof promiseCtor.withResolvers !== 'function') {
  Object.defineProperty(Promise, 'withResolvers', {
    configurable: true,
    writable: true,
    value: function withResolvers<T>() {
      let resolve!: (value: T | PromiseLike<T>) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    },
  });
}

if (typeof URL !== 'undefined') {
  const urlCtor = URL as unknown as Record<string, unknown>;
  if (typeof urlCtor.canParse !== 'function') {
    Object.defineProperty(URL, 'canParse', {
      configurable: true,
      writable: true,
      value: function canParse(url: string, base?: string): boolean {
        try {
          new URL(url, base);
          return true;
        } catch {
          return false;
        }
      },
    });
  }
}

const objectCtor = Object as unknown as Record<string, unknown>;
if (typeof objectCtor.hasOwn !== 'function') {
  Object.defineProperty(Object, 'hasOwn', {
    configurable: true,
    writable: true,
    value: function hasOwn(obj: object, prop: PropertyKey): boolean {
      return Object.prototype.hasOwnProperty.call(obj, prop);
    },
  });
}
