const LOCAL = ["localhost", "127.0.0.1", "[::1]"];

export function assertLocal(address: string) {
  const { hostname } = new URL(address);
  if (!LOCAL.includes(hostname)) throw new Error(`Blocked a connection to ${hostname}. Refund tests may only use this machine`);
}

/** Drops the Supabase settings and makes fetch refuse every address that isn't this machine. */
export function stayLocal() {
  for (const name of Object.keys(process.env)) if (name.includes("SUPABASE")) delete process.env[name];
  const real = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    assertLocal(input instanceof Request ? input.url : String(input));
    // A redirect could lead off this machine after the check.
    return real(input, { ...init, redirect: "error" });
  };
  return () => void (globalThis.fetch = real);
}
