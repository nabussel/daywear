import { localClient, middleware } from "./stylist.mjs";
function install(server) {
  if (process.platform === "darwin")
    server.middlewares.use(middleware(localClient()));
}
export default {
  plugins: [
    {
      name: "daywear-stylist",
      configurePreviewServer: install,
      configureServer: install,
    },
  ],
};
