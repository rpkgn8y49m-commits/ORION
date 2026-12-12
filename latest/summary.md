# Windows test

Windows: Microsoft Windows Server 2025 Datacenter 10.0.26100; PowerShell 5.1.26100.33822; Node v22.23.5

- PASS  install.ps1: parses, ASCII, CRLF 
- PASS  start-orion.ps1: parses, ASCII, CRLF 
- PASS  stop-orion.ps1: parses, ASCII, CRLF 
- PASS  update-orion.ps1: parses, ASCII, CRLF 
- PASS  Install Orion.cmd: parses, ASCII, CRLF 
- PASS  Install Orion.cmd finishes (exit 0)
- PASS  node_modules installed 
- PASS  Start menu: Orion.lnk 
- PASS  Start menu: Stop Orion.lnk 
- PASS  Start menu: Update Orion.lnk 
- PASS  Desktop shortcut 
- PASS  Startup shortcut (answered Yes) 
- PASS  Shortcut points at start-orion.ps1 (-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "D:\a\ORION\ORION\windows\start-orion.ps1")
- PASS  Orion answers on 127.0.0.1:5173 after install 
- PASS  Serves / 
- PASS  Serves /src/main.js 
- PASS  Serves /src/app-legacy.js 
- PASS  Serves /styles/base.css 
- PASS  Listens only on 127.0.0.1 (127.0.0.1)
- PASS  Never serves .env (status 403)
- PASS  Server log written to %LOCALAPPDATA%\Orion 
- PASS  Edge opened Orion as an app, full screen 
- PASS  Stop Orion stops the server 
- PASS  Stop Orion closes Orion's Edge window 
- PASS  Start Orion starts it again 
- PASS  Starting twice keeps one server (1 running)
- PASS  Update Orion finishes (exit 0)
- PASS  Orion is running after the update 
- PASS  Port in use: a plain message (node : Orion is already running (something is using port 5173), so this copy did not start.)
- PASS  Unit tests on Windows (pass 269, fail 0)
- PASS  Orion opens in Edge with no errors (no errors)

0 failed.
