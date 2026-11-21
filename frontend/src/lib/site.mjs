export function productionOrigin(value) {
  if (!value?.trim()) return undefined;
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !url.hostname.includes(".") ||
    /(^|\.)(localhost|example|invalid|test)(\.|$)/i.test(url.hostname) ||
    /^[\d.]+$/.test(url.hostname) ||
    url.hostname.includes(":")
  ) {
    throw new Error(
      "PUBLIC_SITE_URL must be the confirmed public HTTPS origin, without a path",
    );
  }
  return url.origin;
}
