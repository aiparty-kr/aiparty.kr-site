export default {
  worker: {
    name: "aiparty-naeil",
    compatibilityDate: "2026-12-08",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "./map-worker/index.mjs",
    assets: { runWorkerFirst: ["/map/api/*"] },
    env: { ASSETS: { type: "assets" } },
    exports: { Field: { type: "durable-object", storage: "sqlite" } },
  },
};
