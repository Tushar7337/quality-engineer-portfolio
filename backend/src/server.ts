import app from "./app.js";
import { closeTaskDatabase } from "./tasks.js";

const port = Number(process.env.PORT ?? 4000);
const server = app.listen(port, () => {
  console.log(`Quality Lab API listening on http://127.0.0.1:${port}`);
});

function shutdown(): void {
  server.close((error) => {
    if (error) {
      console.error("Could not close the API server cleanly.", error);
      process.exitCode = 1;
    }
    closeTaskDatabase();
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
