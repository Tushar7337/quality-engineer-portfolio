import app from "./app.js";
import { closeDatabase, initializeDatabase } from "./database.js";

const port = Number(process.env.PORT ?? 4000);
await initializeDatabase();
const server = app.listen(port, () => {
  console.log(`Quality Lab listening on port ${port}`);
});

function shutdown(): void {
  server.close((error) => {
    if (error) {
      console.error("Could not close the API server cleanly.", error);
      process.exitCode = 1;
    }
    void closeDatabase().catch((closeError: unknown) => {
      console.error("Could not close the database cleanly.", closeError);
      process.exitCode = 1;
    });
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
