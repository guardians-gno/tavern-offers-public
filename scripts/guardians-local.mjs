// This entry point always starts a disposable chain and always binds to loopback.
if (process.env.TAVERN_ONYX_REALMS || process.env.TAVERN_ONYX_RPC || process.env.TAVERN_PUBLIC_ORIGIN) {
  throw Error("The Guardians rehearsal requires a local-only configuration.");
}
process.env.TAVERN_GUARDIANS_LOCAL="1";
process.env.PORT ||= "5302";
await import("../server.mjs");
