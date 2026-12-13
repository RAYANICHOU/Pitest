import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

const root = path.dirname(fileURLToPath(import.meta.url));
const distDirectory = path.join(root, "dist");
const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || "0.0.0.0";

const app = express();
app.disable("x-powered-by");
app.use(express.static(distDirectory));
app.get("*", (_request, response, next) => {
  response.sendFile(path.join(distDirectory, "index.html"), (error) => {
    if (error) next(error);
  });
});

app.use((error, _request, response, _next) => {
  console.error("App server request failed:", error);
  if (response.headersSent) return;
  return response.status(500).send("The server could not complete the request.");
});

const server = app.listen(port, host, () => {
  console.info(`Pilot Prep server listening on ${host}:${port}`);
});

function shutdown() {
  server.close((error) => {
    if (error) {
      console.error("App server shutdown failed:", error);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
