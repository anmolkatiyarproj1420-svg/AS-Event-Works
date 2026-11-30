export function withProviderTimeout(operation, timeoutMs, timeoutError) {
  const controller = new AbortController();
  let timer;
  const request = Promise.resolve().then(() => operation(controller.signal));
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(timeoutError());
    }, timeoutMs);
  });

  return Promise.race([request, timeout]).finally(() => clearTimeout(timer));
}
