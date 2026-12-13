import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import templatesRoutes from "./routes/templates.routes.js";
import notFound from "./middleware/notFound.js";
import errorHandler from "./middleware/errorHandler.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, "../public");

const app = express();

app.disable("x-powered-by");

// The app is served behind a single reverse proxy (Render/Railway/VPS), so trust
// one hop to get an accurate req.secure for HTTPS-only headers.
app.set("trust proxy", 1);

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), browsing-topics=(), interest-cohort=()"
  );
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");

  // HSTS only on HTTPS responses; a plain-HTTP request must not pin the host.
  // `app.set("trust proxy", 1)` above already makes req.secure read
  // X-Forwarded-Proto for the single trusted hop, so no header check is needed.
  if (req.secure) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  }

  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "script-src 'self'",
      // Inline style attributes are used by the UI; fonts come from Google Fonts.
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self'",
      "connect-src 'self'",
    ].join("; ")
  );
  next();
});

app.use(express.json());
app.use(express.static(publicDir));

// API Routes
app.use("/api", templatesRoutes);

// 404 handler
app.use(notFound);

// Centralized error handler
app.use(errorHandler);

export default app;
