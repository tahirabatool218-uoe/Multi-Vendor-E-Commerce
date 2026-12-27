// Test only, loaded with `node --import`: sends Safepay calls to a local stand-in.
const real = globalThis.fetch;
globalThis.fetch = (url, options) =>
  real(String(url).replace("https://sandbox.api.getsafepay.com", process.env.MOCK_SAFEPAY_URL), options);
