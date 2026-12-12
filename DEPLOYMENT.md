# Publishing PDF Studio

## Public website

Share [PDF Studio](https://pdf-studio-parth824.parth-globalsurat.chatgpt.site/).
The hosted React pages and direct static QR exports can run independently of
the Windows computer. PDF jobs, conversions, saved QR content and video downloads
use this computer. Keep it awake, signed in and online for those features.
Requests pass through the public Site and Cloudflare tunnel. The Site stores
only the current processing address and its last registration time in its bucket.
Local uploads and results follow the retention rules in the app.

On this installation, **share-public.cmd** starts the connector and sets it to
reconnect at Windows sign-in. The connector checks the local application and
renews a signed registration every 45 seconds. If a tunnel expires, it gets
a new processing address behind the same public link. **stop-public.cmd**
pauses processing and prevents automatic reconnection until you enable it again.
The public pages stay online. The connection indicator can take up to three
minutes to expire. To disable automatic startup permanently, remove the
**PDF Studio Public Hosting** shortcut from your Windows Startup folder.

Keep the private signing key in `.runtime/public-site-key.pem` on this computer
and back it up securely alongside `.runtime/qr`. Only the public verification
key belongs in source control. The hosted version uses a separate Sites checkout
with the BUCKET binding. To update the interface, run
`node scripts/sync-public.mjs` with the existing Sites checkout path and build
and republish that checkout. A GitHub push alone does not update the public site.

Use the permanent URL when making new dynamic codes. To access previously saved
QRs from a different browser origin, use **My QR codes → Workspace access** to
restore the original key. Download replacement codes on the permanent address.
Earlier codes printed with temporary addresses cannot be redirected after expiry.

The GitHub repository stores the application source. GitHub Pages cannot run
this app's Next.js API routes, Python backend, or native conversion programs.

## Temporary sharing on other installations

Run `start-local.cmd` from the project directory. The app listens on
`http://127.0.0.1:3000`. This address works only on this computer.

After the local app is running, double-click `share-public.cmd` to create a
temporary public HTTPS URL through Cloudflare Tunnel. It downloads a pinned,
checksum-verified tunnel client into the ignored `.runtime` folder. The URL is
printed in the terminal and saved in `.runtime/tunnel.json`. Anyone with the URL
can use the app. Traffic passes through Cloudflare; conversion processing stays
on this computer. Keep the computer awake and connected.

Use `stop-public.cmd` to stop public access while leaving the local app running.
Starting a new tunnel generates a different URL. Quick Tunnels are for testing,
not permanent hosting, and have no uptime guarantee. A permanent address needs
a configured named tunnel and domain. See the
[Cloudflare Quick Tunnel documentation](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

Do not publish Windows binaries, licenses, temporary uploads, or `.env` files
to GitHub.

## Host on a server

The included Dockerfile builds the Next.js application and installs Python,
LibreOffice, FFmpeg, Calibre, Ghostscript, and OCR dependencies. A Docker-capable
web host can build it directly from the repository and expose port 3000 through
HTTPS. The application also honors the host's `PORT` environment variable.

On a machine with Docker installed:

```sh
docker compose up --build -d
```

This Compose configuration binds to localhost. Place an HTTPS reverse proxy in
front of it for public hosting. The Docker build has not been verified on the
current Windows computer because Docker is not installed here.

Hosting moves uploaded documents to the selected server for processing; no
CloudConvert API is used. This differs from keeping files on this computer.
Choose the hosting account and plan before creating a service.

## Conversion availability

Availability is detected from the engines installed on the deployment machine.
The expanded Windows setup is not bundled into the Linux Docker image. In
particular, the image does not currently install RAR creation, native 7-Zip,
or ImageMagick. Some LibreOffice export filters also vary by version. Do not
assume the local Windows format count applies to a server deployment.

After deployment, verify `/api/health`, `/api/convert`, and a real upload,
conversion, and download for each required category. Conversion files are
temporary; saved workflows and favorites are browser-local.
