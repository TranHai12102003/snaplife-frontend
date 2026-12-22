import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const backendProjectDir = path.resolve(projectRoot, '..', 'snaplife-backend', 'SL.WebApi');
const require = createRequire(import.meta.url);

const VIRTUAL_ADAPTER_REGEX =
  /vethernet|wsl|hyper-v|docker|vmware|virtualbox|vbox|tailscale|zerotier|hamachi|bluetooth|loopback|nordlynx|wireguard|\btun\d*|\btap\d*/i;

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = {};
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) {
      result[key] = value;
    }
  }
  return result;
}

function detectLanIp() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs || VIRTUAL_ADAPTER_REGEX.test(name)) continue;

    for (const addr of addrs) {
      if (addr.internal || addr.family !== 'IPv4') continue;
      if (addr.address.startsWith('169.254.')) continue; // link-local

      let score = 0;
      if (/wi-fi|wifi|wlan|wireless/i.test(name)) score += 100;
      else if (/ethernet|en0|eth0/i.test(name)) score += 50;

      if (addr.address.startsWith('192.168.')) score += 20;
      else if (addr.address.startsWith('10.')) score += 15;
      else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(addr.address)) score += 10;

      candidates.push({ name, address: addr.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] ?? null;
}

function isPortOpen(port, host = '127.0.0.1', timeoutMs = 800) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (open) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

async function waitForPort(port, timeoutMs = 60000, isAborted = () => false) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (isAborted()) return false;
    if (await isPortOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 700));
  }
  return false;
}

function killProcessTree(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  try {
    if (process.platform === 'win32' && child.pid) {
      execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
      });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // Process may have already exited
  }
}

async function ensureBackendRunning(apiPort, shouldAutoStart, showBackendLogs) {
  const alreadyRunning = await isPortOpen(apiPort);
  if (alreadyRunning) {
    console.log(`  Backend   : Đang chạy sẵn tại http://localhost:${apiPort} (tái sử dụng)`);
    return null;
  }

  if (!shouldAutoStart) {
    console.warn(
      `  Backend   : ⚠ Chưa thấy backend chạy trên port ${apiPort}. Hãy bật SL.WebApi (profile http) hoặc dùng "npm run dev" để tự động bật cả backend.`
    );
    return null;
  }

  if (!fs.existsSync(backendProjectDir)) {
    console.warn(`  Backend   : ⚠ Không tìm thấy thư mục ${backendProjectDir}, bỏ qua tự khởi động.`);
    return null;
  }

  console.log(`  Backend   : Đang tự khởi động SL.WebApi tại port ${apiPort}...`);
  let exitedEarly = false;
  let stderrTail = '';

  // Never pipe stdout without draining it (can fill OS pipe buffer and stall dotnet on Windows)
  const backendChild = spawn('dotnet', ['run', '--launch-profile', 'http'], {
    cwd: backendProjectDir,
    stdio: ['ignore', showBackendLogs ? 'inherit' : 'ignore', 'pipe'],
  });

  backendChild.stderr.on('data', (chunk) => {
    const text = chunk.toString();
    stderrTail = (stderrTail + text).slice(-1200);
    if (showBackendLogs) {
      process.stderr.write(text);
    }
  });

  backendChild.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      exitedEarly = true;
    }
  });

  backendChild.on('error', (err) => {
    exitedEarly = true;
    stderrTail = err.message;
  });

  const ready = await waitForPort(apiPort, 60000, () => exitedEarly);
  if (!ready) {
    killProcessTree(backendChild);
    console.error(
      `  Backend   : ✗ Không khởi động được SL.WebApi trên port ${apiPort}.\n${stderrTail.trim()}`
    );
    process.exit(1);
  }

  console.log(`  Backend   : ✓ Đã sẵn sàng tại http://0.0.0.0:${apiPort}`);
  return backendChild;
}

async function startBackendCloudflareTunnel(apiPort) {
  const { bin, install, Tunnel } = require('cloudflared');

  if (!fs.existsSync(bin)) {
    console.log('  Tunnel API: Đang tải cloudflared lần đầu (chỉ tải 1 lần duy nhất)...');
    await install(bin);
  }

  console.log(`  Tunnel API: Đang mở Cloudflare HTTPS Tunnel cho port ${apiPort}...`);

  const tunnel = Tunnel.quick(`http://127.0.0.1:${apiPort}`);

  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      tunnel.stop();
      reject(new Error('Quá thời gian chờ Cloudflare Tunnel (30s). Hãy kiểm tra kết nối Internet.'));
    }, 30000);

    let resolvedUrl = null;

    tunnel.once('url', (tunnelUrl) => {
      resolvedUrl = tunnelUrl;
      const readyGrace = setTimeout(() => {
        clearTimeout(timer);
        resolve(resolvedUrl);
      }, 2500);

      tunnel.once('connected', () => {
        clearTimeout(readyGrace);
        clearTimeout(timer);
        resolve(resolvedUrl);
      });
    });

    tunnel.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    tunnel.once('exit', (code) => {
      if (!resolvedUrl) {
        clearTimeout(timer);
        reject(new Error(`cloudflared thoát sớm với mã lỗi ${code}`));
      }
    });
  });

  console.log(`  Tunnel API: ✓ ${url}`);
  return { tunnel, url };
}

function isRemoteApiUrl(url) {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return host !== 'localhost' && host !== '127.0.0.1' && host !== '::1';
  } catch {
    return false;
  }
}

function setupAdbReverse(apiPort, includeApiPort = true) {
  const ports = includeApiPort ? [8081, apiPort] : [8081];
  for (const port of ports) {
    try {
      execFileSync('adb', ['reverse', `tcp:${port}`, `tcp:${port}`], {
        stdio: 'pipe',
      });
      console.log(`  ✓ adb reverse tcp:${port} -> tcp:${port}`);
    } catch {
      console.error(
        `  ✗ Không chạy được "adb reverse tcp:${port}". Hãy đảm bảo đã cài adb, cắm cáp USB và bật USB Debugging trên điện thoại.`
      );
      process.exit(1);
    }
  }
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const isAnywhereMode = rawArgs.includes('--anywhere');
  const isWithBackend = rawArgs.includes('--with-backend') || isAnywhereMode;
  const isNoBackend = rawArgs.includes('--no-backend');
  const isUsbMode = rawArgs.includes('--usb');
  const showBackendLogs = rawArgs.includes('--backend-logs');
  const isDryRun = rawArgs.includes('--dry-run');

  const internalFlags = new Set([
    '--anywhere',
    '--with-backend',
    '--no-backend',
    '--usb',
    '--backend-logs',
    '--dry-run',
  ]);
  const forwardedArgs = rawArgs.filter((arg) => !internalFlags.has(arg));

  if (isAnywhereMode && !forwardedArgs.includes('--tunnel')) {
    forwardedArgs.push('--tunnel');
  }

  // Follow Expo's development env precedence (shell > .env.development.local > .env.development > .env)
  const fileEnv = {
    ...parseEnvFile(path.join(projectRoot, '.env')),
    ...parseEnvFile(path.join(projectRoot, '.env.development')),
    ...parseEnvFile(path.join(projectRoot, '.env.development.local')),
  };

  const env = { ...fileEnv, ...process.env };
  const apiPort = Number(env.EXPO_PUBLIC_API_PORT?.trim()) || 5000;
  const hasRemoteApi = isRemoteApiUrl(env.EXPO_PUBLIC_API_URL);
  const detected = detectLanIp();

  let backendChild = null;
  let backendTunnel = null;
  let expoChild = null;
  let cleaningUp = false;

  const cleanup = () => {
    if (cleaningUp) return;
    cleaningUp = true;
    if (backendTunnel) {
      try {
        backendTunnel.stop();
      } catch {
        // ignore
      }
    }
    killProcessTree(expoChild);
    killProcessTree(backendChild);
  };

  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    cleanup();
    process.exit(0);
  });
  process.on('exit', cleanup);

  console.log('\n[SnapLife Dev]');

  if (isAnywhereMode) {
    console.log(
      hasRemoteApi
        ? '  Mode      : Remote Backend + Expo Tunnel (chạy mọi Wi-Fi/4G)'
        : '  Mode      : Anywhere Zero-Config (Backend Tunnel + Expo Tunnel — chạy mọi Wi-Fi/4G)'
    );
    if (isDryRun) {
      if (!hasRemoteApi) {
        console.log(`  Backend   : Kiểm tra / tự bật SL.WebApi (port ${apiPort})`);
      }
      console.log(
        `  API URL   : ${env.EXPO_PUBLIC_API_URL || '(Tự mở Cloudflare HTTPS Tunnel cho port ' + apiPort + ')'}`
      );
      console.log('');
      process.exit(0);
    }

    if (hasRemoteApi) {
      console.log(`  API URL   : ${env.EXPO_PUBLIC_API_URL} (Remote Backend — bỏ qua local dotnet & cloudflared)`);
    } else {
      backendChild = await ensureBackendRunning(
        apiPort,
        isWithBackend && !isNoBackend,
        showBackendLogs
      );

      if (!env.EXPO_PUBLIC_API_URL) {
        const result = await startBackendCloudflareTunnel(apiPort);
        backendTunnel = result.tunnel;
        env.EXPO_PUBLIC_API_URL = result.url;
      } else {
        console.log(`  API URL   : ${env.EXPO_PUBLIC_API_URL} (từ .env.development.local)`);
      }
    }
  } else if (isUsbMode) {
    console.log(
      hasRemoteApi
        ? '  Mode      : USB Metro (adb reverse 8081) + Remote Backend'
        : '  Mode      : USB (adb reverse + localhost)'
    );
    if (!isDryRun) {
      if (!hasRemoteApi) {
        backendChild = await ensureBackendRunning(
          apiPort,
          isWithBackend && !isNoBackend,
          showBackendLogs
        );
      }
      setupAdbReverse(apiPort, !hasRemoteApi);
    }
    if (!env.EXPO_PUBLIC_API_URL) {
      env.EXPO_PUBLIC_API_URL = `http://127.0.0.1:${apiPort}`;
    }
    if (!forwardedArgs.includes('--localhost')) {
      forwardedArgs.push('--localhost');
    }
    console.log('  Metro     : exp://127.0.0.1:8081');
    console.log(`  API URL   : ${env.EXPO_PUBLIC_API_URL}`);
  } else {
    const isExplicitExpoTunnel = forwardedArgs.includes('--tunnel');
    const hostIp = env.REACT_NATIVE_PACKAGER_HOSTNAME?.trim() || detected?.address || null;

    if (!isExplicitExpoTunnel && hostIp) {
      env.REACT_NATIVE_PACKAGER_HOSTNAME = hostIp;
    }

    if (!env.EXPO_PUBLIC_API_URL && hostIp) {
      env.EXPO_PUBLIC_LAN_IP = hostIp;
    }

    console.log(
      `  Mode      : ${
        isExplicitExpoTunnel
          ? hasRemoteApi
            ? 'Expo Tunnel (Metro) + Remote Backend'
            : 'Expo Tunnel (Metro)'
          : hasRemoteApi
            ? 'LAN Wi-Fi (Metro) + Remote Backend'
            : 'LAN Wi-Fi (tự nhận IP mỗi lần đổi Wi-Fi)'
      }`
    );
    if (detected) {
      console.log(`  Wi-Fi IP  : ${detected.address} (${detected.name})`);
    } else if (!isExplicitExpoTunnel) {
      console.warn('  Wi-Fi IP  : Không tự nhận diện được IP LAN');
    }

    if (!isDryRun && !hasRemoteApi) {
      backendChild = await ensureBackendRunning(
        apiPort,
        isWithBackend && !isNoBackend,
        showBackendLogs
      );
    }

    if (hasRemoteApi) {
      console.log(`  API URL   : ${env.EXPO_PUBLIC_API_URL} (Remote Backend — bỏ qua local dotnet & cloudflared)`);
    } else {
      const mobileApiDisplay =
        env.EXPO_PUBLIC_API_URL || (hostIp ? `http://${hostIp}:${apiPort}` : `(auto port ${apiPort})`);
      const webApiDisplay = env.EXPO_PUBLIC_API_URL || `http://localhost:${apiPort}`;
      console.log(`  API Mobile: ${mobileApiDisplay}`);
      console.log(`  API Web   : ${webApiDisplay}`);
    }
  }

  console.log('  Expo      : Đang khởi động Metro...\n');

  if (isDryRun) {
    process.exit(0);
  }

  const expoCliPath = path.join(projectRoot, 'node_modules', 'expo', 'bin', 'cli');
  if (!fs.existsSync(expoCliPath)) {
    console.error('Không tìm thấy Expo CLI trong node_modules. Hãy chạy `npm install` trước.');
    cleanup();
    process.exit(1);
  }

  expoChild = spawn(process.execPath, [expoCliPath, 'start', ...forwardedArgs], {
    cwd: projectRoot,
    env,
    stdio: 'inherit',
  });

  expoChild.on('error', (err) => {
    console.error('Lỗi khi khởi chạy Expo CLI:', err.message);
    cleanup();
    process.exit(1);
  });

  expoChild.on('exit', (code, signal) => {
    cleanup();
    if (signal) {
      process.kill(process.pid, signal);
    } else {
      process.exit(code ?? 0);
    }
  });
}

main().catch((err) => {
  console.error('\n[SnapLife Dev Error]', err?.message || err);
  process.exit(1);
});
