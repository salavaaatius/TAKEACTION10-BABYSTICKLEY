// Minimal TLS sink for the isolated CI network. Discard all message contents.
import { createServer } from "node:tls";
import { readFileSync } from "node:fs";
createServer(
  {
    key: readFileSync("/certs/smtp.key"),
    cert: readFileSync("/certs/smtp.crt"),
  },
  (socket) => {
    socket.write("220 smtp ESMTP\r\n");
    let buffer = "",
      data = false;
    socket.on("error", () => socket.destroy());
    socket.on("data", (chunk) => {
      buffer += chunk;
      while (buffer.includes("\r\n")) {
        const end = buffer.indexOf("\r\n");
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data) {
          if (line !== ".") continue;
          console.log("Message accepted");
          data = false;
        } else if (line === "DATA") {
          data = true;
          socket.write("354 Send data\r\n");
          continue;
        } else if (line === "QUIT") {
          socket.end("221 Bye\r\n");
          return;
        }
        socket.write("250 OK\r\n");
      }
    });
  },
).listen(2465);
