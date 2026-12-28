export default defineResuxPlugin((app) => {
  app.provide("examplePlugin", "plugins/example.server.ts loaded");
});
