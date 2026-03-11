import geoip from 'geoip-lite'

const BLOCKED_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>403 - Access Restricted</title>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css" crossorigin="anonymous" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #0c0c1a;
      color: #e2e2f0;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
    }
    .box {
      text-align: center;
      padding: 48px 40px;
      background: #171727;
      border: 1px solid #252540;
      border-radius: 16px;
      max-width: 420px;
      width: 90%;
    }
    .icon-wrap {
      width: 72px;
      height: 72px;
      background: rgba(239,68,68,0.12);
      border: 1px solid rgba(239,68,68,0.30);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 24px;
      font-size: 28px;
      color: #ef4444;
    }
    h1 { font-size: 20px; font-weight: 700; margin-bottom: 10px; color: #e2e2f0; }
    p  { font-size: 13.5px; color: #8888b0; line-height: 1.6; }
    .code {
      display: inline-block;
      margin-top: 24px;
      font-size: 11px;
      color: #50507a;
      background: #1c1c2e;
      border: 1px solid #252540;
      border-radius: 6px;
      padding: 4px 12px;
      letter-spacing: 0.5px;
    }
  </style>
</head>
<body>
  <div class="box">
    <div class="icon-wrap">
      <i class="fa-solid fa-shield-halved"></i>
    </div>
    <h1>Access Restricted</h1>
    <p>This application is currently only available in authorized regions during the development phase.</p>
    <span class="code">ERR_REGION_BLOCKED &mdash; 403 Forbidden</span>
  </div>
</body>
</html>`

// RFC 1918 private ranges + link-local + loopback
const PRIVATE_RANGES = [
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^169\.254\./,
  /^::1$/,
  /^fc00:/,
  /^fe80:/,
]

function isPrivateIP(ip) {
  return PRIVATE_RANGES.some(re => re.test(ip))
}

/**
 * Vite plugin that restricts access by country using GeoIP.
 * Loopback and RFC-1918 private IPs are always allowed (internal/health checks).
 * @param {string[]} allowedCountries - ISO 3166-1 alpha-2 country codes
 */
export function geoipGuard(allowedCountries = ['PH', 'US']) {
  return {
    name: 'vite-plugin-geoip-guard',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        // Resolve real client IP — prefer X-Forwarded-For (Azure/proxy), strip IPv6 prefix
        const raw =
          (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
          req.socket?.remoteAddress ||
          ''
        const ip = raw.replace(/^::ffff:/, '')

        // Always pass private / internal IPs through (no GeoIP lookup needed)
        if (!ip || isPrivateIP(ip)) {
          return next()
        }

        const geo = geoip.lookup(ip)
        const country = geo?.country || 'UNKNOWN'

        if (!allowedCountries.includes(country)) {
          console.warn(`[geoip-guard] BLOCKED  ${ip}  country=${country}`)
          res.statusCode = 403
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(BLOCKED_HTML)
          return
        }

        console.log(`[geoip-guard] ALLOWED  ${ip}  country=${country}`)
        next()
      })
    },
  }
}
