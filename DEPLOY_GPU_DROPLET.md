# GPU Droplet Deployment (Native, No Docker)

## Local (Windows PowerShell)

Set variables
```powershell
$IP = "178.128.227.142"
$KEY = "C:\Users\cosyc\sshkeyaugust"
```

Package repo and upload
```powershell
Compress-Archive -Path * -DestinationPath ai-yzy.zip -Force
scp -i $KEY -o StrictHostKeyChecking=accept-new .\ai-yzy.zip "root@${IP}:/opt/"
```

Unpack and install remotely
```powershell
ssh -i $KEY -o StrictHostKeyChecking=accept-new "root@${IP}" "apt-get update -y && apt-get install -y unzip && rm -rf /opt/ai-yzy && mkdir -p /opt/ai-yzy && unzip -o /opt/ai-yzy.zip -d /opt/ai-yzy"
```

Create venv, install deps, prep prompt
```powershell
ssh -i $KEY -o StrictHostKeyChecking=accept-new "root@${IP}" "apt-get install -y python3 python3-venv python3-pip ffmpeg libsndfile1 && python3 -m venv /opt/ai-yzy-venv && source /opt/ai-yzy-venv/bin/activate && python -m pip install --upgrade pip && pip install torch==2.3.1+cu121 torchaudio==2.3.1+cu121 --index-url https://download.pytorch.org/whl/cu121 && pip install transformers==4.33.0 TTS==0.22.0 gunicorn Flask Flask-Cors soundfile && cd /opt/ai-yzy && ffmpeg -y -i kanye_voice3.wav -acodec pcm_s16le -ac 1 -ar 22050 kanye_voice_prompt.wav"
```

Run server (foreground to verify)
```powershell
ssh -i $KEY -o StrictHostKeyChecking=accept-new "root@${IP}" "source /opt/ai-yzy-venv/bin/activate && export COQUI_TOS_AGREED=1 && cd /opt/ai-yzy && gunicorn --bind 0.0.0.0:9001 --workers 1 --timeout 600 server:app"
```

Run server (background)
```powershell
ssh -i $KEY -o StrictHostKeyChecking=accept-new "root@${IP}" "source /opt/ai-yzy-venv/bin/activate && export COQUI_TOS_AGREED=1 && cd /opt/ai-yzy && nohup gunicorn --bind 0.0.0.0:9001 --workers 1 --timeout 600 server:app >/var/log/ai-yzy.log 2>&1 &"
```

## Windows PowerShell — Test the API

Use $($IP) to avoid PowerShell parsing `$IP:9001` incorrectly.

```powershell
$IP   = "178.128.227.142"
$uri  = "http://$($IP):9001/synthesize"
$body = '{"text":"Hello from GPU droplet"}'

# Invoke-WebRequest
$r = Invoke-WebRequest -Method Post -Uri $uri -ContentType 'application/json' -Body $body -OutFile hello.wav
$r.StatusCode  # expect 200
Get-Item .\hello.wav | Select-Object Name, Length

# or curl.exe (not the PowerShell alias)
curl.exe -s -X POST -H "Content-Type: application/json" -d "$body" "$uri" -o hello.wav
```

Troubleshooting:
- If you see `http:///synthesize` or curl "bad hostname", ensure the URL uses `http://$($IP):9001/...`.
- Quick port check: `Test-NetConnection -ComputerName $IP -Port 9001`.

## Droplet (Ubuntu) — Direct Commands

Unpack and install
```bash
apt-get update -y
apt-get install -y unzip
rm -rf /opt/ai-yzy
mkdir -p /opt/ai-yzy
unzip -o /opt/ai-yzy.zip -d /opt/ai-yzy
apt-get install -y python3 python3-venv python3-pip ffmpeg libsndfile1
```

Python env and deps
```bash
python3 -m venv /opt/ai-yzy-venv
source /opt/ai-yzy-venv/bin/activate
python -m pip install --upgrade pip
pip install torch==2.3.1+cu121 torchaudio==2.3.1+cu121 --index-url https://download.pytorch.org/whl/cu121
pip install transformers==4.33.0 TTS==0.22.0 gunicorn Flask Flask-Cors soundfile
```

Prepare prompt and run
```bash
cd /opt/ai-yzy
ffmpeg -y -i kanye_voice3.wav -acodec pcm_s16le -ac 1 -ar 22050 kanye_voice_prompt.wav
export COQUI_TOS_AGREED=1
gunicorn --bind 0.0.0.0:9001 --workers 1 --timeout 600 server:app
```

Background run
```bash
nohup gunicorn --bind 0.0.0.0:9001 --workers 1 --timeout 600 server:app >/var/log/ai-yzy.log 2>&1 &
```

## Systemd Service

Create runner
```bash
cat >/opt/ai-yzy/run-backend.sh <<'EOF'
#!/usr/bin/env bash
set -e
source /opt/ai-yzy-venv/bin/activate
export COQUI_TOS_AGREED=1
cd /opt/ai-yzy
exec gunicorn --bind 0.0.0.0:9001 --workers 1 --timeout 600 server:app
EOF
chmod +x /opt/ai-yzy/run-backend.sh
```

Create service
```bash
cat >/etc/systemd/system/ai-yzy-backend.service <<'EOF'
[Unit]
Description=AI-YZY GPU TTS (native)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/ai-yzy
ExecStart=/opt/ai-yzy/run-backend.sh
Restart=on-failure
RestartSec=3
# Environment and PATH so CUDA is visible under systemd
Environment=COQUI_TOS_AGREED=1
Environment=CUDA_VISIBLE_DEVICES=0
Environment=LD_LIBRARY_PATH=/usr/local/cuda/lib64:/usr/lib/x86_64-linux-gnu
Environment=PATH=/usr/local/cuda/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Environment=PYTHONUNBUFFERED=1
# Send logs to journald (see persistence steps below)
StandardOutput=journal
StandardError=journal
TimeoutStartSec=300

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now ai-yzy-backend
# open firewall (if UFW enabled) and verify
ufw allow 9001/tcp || true
systemctl status ai-yzy-backend --no-pager
ss -ltnp | grep 9001 || true
```

Make journald persistent (DigitalOcean images sometimes don’t retain unit logs by default):
```bash
mkdir -p /etc/systemd/journald.conf.d /var/log/journal
printf 'Storage=persistent\n' > /etc/systemd/journald.conf.d/99-persistent.conf
systemctl restart systemd-journald
systemctl restart ai-yzy-backend
journalctl -u ai-yzy-backend -n 100 --no-pager
```

Optional: file-logging alternative (simple, if you prefer logs in /var/log)
```bash
cat >/opt/ai-yzy/run-backend.sh <<'EOF'
#!/usr/bin/env bash
set -e
source /opt/ai-yzy-venv/bin/activate
export COQUI_TOS_AGREED=1
cd /opt/ai-yzy
exec gunicorn --bind 0.0.0.0:9001 --workers 1 --timeout 600 \
  --access-logfile /var/log/ai-yzy.access.log \
  --error-logfile /var/log/ai-yzy.error.log \
  server:app
EOF
chmod +x /opt/ai-yzy/run-backend.sh
touch /var/log/ai-yzy.access.log /var/log/ai-yzy.error.log
systemctl restart ai-yzy-backend
tail -n 100 /var/log/ai-yzy.error.log
tail -n 50 /var/log/ai-yzy.access.log
```

## Frontend configuration (point to droplet TTS)

Create `.env.local` in project root on your PC so the frontend calls the droplet instead of localhost:
```dotenv
VITE_TTS_BASE=http://178.128.227.142:9001
```

Restart Vite:
```powershell
npm run dev
```

## Quick update workflow (Windows ➜ Droplet)

Push a backend file and restart the service.

```powershell
$IP  = "178.128.227.142"
$KEY = "C:\\Users\\cosyc\\sshkeyaugust"

# Example: update server.py (the exact command you ran)
scp -i $KEY C:\\Users\\cosyc\\ai-yzy\\server.py root@${IP}:/opt/ai-yzy/

# Optionally push other assets, e.g., the voice prompt
# scp -i $KEY C:\\Users\\cosyc\\ai-yzy\\kanye_voice_prompt.wav root@${IP}:/opt/ai-yzy/

# Restart backend (on the droplet)
ssh -i $KEY root@${IP} "systemctl restart ai-yzy-backend && sleep 1 && systemctl status ai-yzy-backend --no-pager | head -n 20"

# Quick test from Windows
$uri  = "http://$($IP):9001/synthesize"
$body = '{"text":"Hello from GPU droplet"}'
curl.exe -s -X POST -H "Content-Type: application/json" -d "$body" "$uri" -o hello.wav
Get-Item .\\hello.wav | Select-Object Name, Length
```

## Push ALL changes (Windows ➜ Droplet)

Two options. Zip upload is fastest and most reliable on Windows.

1) Zip upload + remote unzip (recommended)
```powershell
$IP  = "178.128.227.142"
$KEY = "C:\\Users\\cosyc\\sshkeyaugust"

# Create/update archive of your working directory
Compress-Archive -Path * -DestinationPath ai-yzy.zip -Force

# Copy to droplet
scp -i $KEY -o StrictHostKeyChecking=accept-new .\ai-yzy.zip "root@${IP}:/opt/"

# Unzip on droplet, then restart service
ssh -i $KEY -o StrictHostKeyChecking=accept-new "root@${IP}" `
  "rm -rf /opt/ai-yzy && mkdir -p /opt/ai-yzy && unzip -o /opt/ai-yzy.zip -d /opt/ai-yzy && systemctl restart ai-yzy-backend && sleep 1 && systemctl status ai-yzy-backend --no-pager | head -n 20"

# Quick test from Windows
$uri  = "http://$($IP):9001/synthesize"
$body = '{"text":"Hello after full deploy"}'
curl.exe -s -X POST -H "Content-Type: application/json" -d "$body" "$uri" -o hello-full.wav
Get-Item .\hello-full.wav | Select-Object Name, Length
```

2) Copy the whole folder recursively with scp (simpler, slower for many small files)
```powershell
$IP  = "178.128.227.142"
$KEY = "C:\\Users\\cosyc\\sshkeyaugust"

# Mirror your local folder to /opt/ai-yzy (overwrites existing files)
scp -i $KEY -r -o StrictHostKeyChecking=accept-new `
  C:\\Users\\cosyc\\ai-yzy\\* `
  "root@${IP}:/opt/ai-yzy/"

# Restart and quick check
ssh -i $KEY -o StrictHostKeyChecking=accept-new "root@${IP}" `
  "systemctl restart ai-yzy-backend && sleep 1 && systemctl status ai-yzy-backend --no-pager | head -n 20"
```

Tip: If you need exclusions with a smarter sync, use rsync via WSL, or keep using the zip method which is efficient and predictable on Windows.

## Troubleshooting: HTTP vs HTTPS and 400/404

- The backend in `server.py` exposes only HTTP on port 9001 and no route for `/`.
  - Visiting `http://<IP>:9001/` returns 404 (expected). Use the API endpoint `http://<IP>:9001/synthesize`.
  - Using `https://<IP>:9001/...` will fail unless you put Nginx in front with TLS. Stick to HTTP for now.
- A 400 on `/synthesize` means the JSON body was missing or invalid.
  - Send header `Content-Type: application/json` and a body like `{"text":"Hello"}`.

## Auto-Restart Services During apt Installs

One-shot (session only)
```bash
export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a
apt-get update -y
apt-get install -y unzip python3 python3-venv python3-pip ffmpeg libsndfile1
```

# Permanent
```bash
printf '%s\n' '$nrconf{restart} = "a";' > /etc/needrestart/needrestart.conf
```

# Example combined
```bash
export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a
apt-get update -y
apt-get install -y unzip
```

## HTTPS with Nginx + Let's Encrypt (sim.virtual-yzy.com)

# Exact steps used to enable HTTPS.

# 1) Bind backend to localhost and restart
```bash
tee /opt/ai-yzy/run-backend.sh >/dev/null <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
source /opt/ai-yzy-venv/bin/activate
export COQUI_TOS_AGREED=1
cd /opt/ai-yzy
exec gunicorn --bind 127.0.0.1:9001 --workers 1 --timeout 600 server:app
EOF
chmod +x /opt/ai-yzy/run-backend.sh

# Ensure the systemd unit points to that runner
systemctl cat ai-yzy-backend | sed -n '1,200p'

# Restart
systemctl daemon-reload
systemctl start ai-yzy-backend

# Verify it’s localhost-only now
ss -ltnp | grep 9001
```

# 2) Ensure Nginx site is enabled and default disabled
```bash
# Ensure your site file is present and enabled
ls -l /etc/nginx/sites-available/ai-yzy /etc/nginx/sites-enabled/ai-yzy

# Optionally remove the default site to avoid confusion
rm -f /etc/nginx/sites-enabled/default || true

# Quick syntax test and reload
nginx -t && systemctl reload nginx
```

# 3) Fix needrestart config and sync system time
```bash
rm -f /etc/needrestart/needrestart.conf
printf '%s\n' '$nrconf{restart} = "a";' > /etc/needrestart/needrestart.conf

timedatectl status
timedatectl set-ntp true
systemctl restart systemd-timesyncd
timedatectl status
```

# 4) Issue certificates (staging first, then production)
```bash
EMAIL="you@yourdomain.com"

# Staging first (no rate limits). If this succeeds, production will too.
certbot -v --nginx -d sim.virtual-yzy.com --redirect -m "$EMAIL" --agree-tos -n \
  --server https://acme-staging-v02.api.letsencrypt.org/directory

# If staging works, request a real cert:
certbot --nginx -d sim.virtual-yzy.com --redirect -m "$EMAIL" --agree-tos -n
```

# On success you’ll see messages like:
```
Successfully received certificate.
Certificate is saved at: /etc/letsencrypt/live/sim.virtual-yzy.com/fullchain.pem
Key is saved at:         /etc/letsencrypt/live/sim.virtual-yzy.com/privkey.pem
Successfully deployed certificate for sim.virtual-yzy.com to /etc/nginx/sites-enabled/ai-yzy
Redirecting all traffic on port 80 to ssl
Congratulations! You have successfully enabled HTTPS on https://sim.virtual-yzy.com

# Tailored deployment instructions for the current droplet:
# - Service: ai-yzy-backend
# - App directory: /opt/ai-yzy
# - Python: /usr/bin/python3
# - No Node.js on the droplet
# - Nginx site: sim.virtual-yzy.com
# - WebSocket relay
