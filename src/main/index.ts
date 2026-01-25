import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { autoUpdater } from 'electron-updater'
import log from 'electron-log'
import axios from 'axios'
import http from 'http'
import https from 'https'
import icon from '../../resources/icon.png?asset'

autoUpdater.logger = log
if (autoUpdater.logger && 'transports' in autoUpdater.logger) {
  ;(autoUpdater.logger as any).transports.file.level = 'info'
}

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

// Override console with electron-log
Object.assign(console, log.functions);
log.transports.file.level = 'info';
log.info('[Main] Logger initialized. version:', app.getVersion());

// Silence harmless DevTools errors (Must be before app is ready)
app.commandLine.appendSwitch('disable-features', 'Autofill');

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    title: 'Nova IPTV',
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      webSecurity: false,
      allowRunningInsecureContent: true
    }
  })

  
  // Global Header Interception to bypass Provider blocks
  mainWindow.webContents.session.webRequest.onBeforeSendHeaders(
    { urls: ['*://*/*'] },
    (details, callback) => {
      const { requestHeaders } = details;
      
      // Ignore internal protocols (chrome, devtools, etc)
      if (!details.url.startsWith('http')) {
        return callback({ requestHeaders });
      }

      const url = new URL(details.url);

      // 1. Handle YouTube/Google
      if (
        url.hostname.includes('youtube.com') ||
        url.hostname.includes('google.com') ||
        url.hostname.includes('googlevideo.com')
      ) {
        requestHeaders['User-Agent'] = BROWSER_UA;
        requestHeaders['Origin'] = 'https://www.youtube.com';
        requestHeaders['Referer'] = 'https://www.youtube.com/';
        return callback({ requestHeaders });
      }

      // 2. Handle HLS/TS Stream Requests (Player segments)
      // Expanded detection to catch segments without traditional extensions
      const isStreamRequest = 
        url.pathname.match(/\.(ts|m3u8|mp4|aac|m4s|m4a|m4v)$|segment|chunk/i) || 
        url.pathname.includes('/hls/') ||
        url.pathname.includes('/mpegts/') ||
        url.pathname.includes('/live/') ||
        url.pathname.includes('/movie/') ||
        url.pathname.includes('/series/');

      if (isStreamRequest) {
        requestHeaders['User-Agent'] = BROWSER_UA;
        const originUrl = `${url.protocol}//${url.host}`;
        requestHeaders['Referer'] = originUrl + '/';
        
        // Windows-specific: Origin can trigger strict CORS checks or Forbidden on some CDNs
        delete requestHeaders['Origin'];
        
        // Critical for Windows stability with many providers
        requestHeaders['Connection'] = 'keep-alive';
        requestHeaders['Accept'] = '*/*';

        // More aggressive cleaning for Windows/Chromium
        requestHeaders['Range'] = 'bytes=0-';
        
        // Remove strictly controlled and fingerprinting headers
        delete requestHeaders['X-Requested-With'];
        delete requestHeaders['Sec-Fetch-Mode'];
        delete requestHeaders['Sec-Fetch-Site'];
        delete requestHeaders['Sec-Fetch-Dest'];
        delete requestHeaders['Sec-Fetch-User'];
        delete requestHeaders['sec-ch-ua'];
        delete requestHeaders['sec-ch-ua-mobile'];
        delete requestHeaders['sec-ch-ua-platform'];
        
        return callback({ requestHeaders });
      }

      // 3. For EVERYTHING ELSE (including IPTV API calls via Axios proxy):
      // Do ABSOLUTELY NOTHING here. Let the original headers set in Axios pass through.
      // This prevents stripping of any headers that providers might require for big API lists.
      callback({ requestHeaders });
    }
  );

  // CORS Bypass: Force Access-Control-Allow-Origin: * for all stream segments
  mainWindow.webContents.session.webRequest.onHeadersReceived(
    { urls: ['*://*/*'] },
    (details, callback) => {
      const { responseHeaders } = details;
      const url = new URL(details.url);
      
      const isStreamResponse = 
        url.pathname.match(/\.(ts|m3u8|mp4|aac|m4s|m4a|m4v)$|segment|chunk/i) || 
        url.pathname.includes('/hls/') ||
        url.pathname.includes('/mpegts/') ||
        url.pathname.includes('/live/') ||
        url.pathname.includes('/movie/') ||
        url.pathname.includes('/series/');

      if (isStreamResponse && responseHeaders) {
        // Enforce broad CORS headers
        responseHeaders['Access-Control-Allow-Origin'] = ['*'];
        responseHeaders['Access-Control-Allow-Methods'] = ['GET, OPTIONS'];
        responseHeaders['Access-Control-Allow-Headers'] = ['*'];
        responseHeaders['Access-Control-Expose-Headers'] = ['*'];
        
        // Remove restrictive security headers that might block the renderer
        delete responseHeaders['Content-Security-Policy'];
        delete responseHeaders['X-Content-Type-Options'];
        delete responseHeaders['X-Frame-Options'];
      }

      callback({ responseHeaders });
    }
  );

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
    // Check for updates on startup
    autoUpdater.checkForUpdatesAndNotify()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.novaiptv.app')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.on('renderer-log', (_event, { level, message }) => {
    const logger = (log as any)[level] || log.info;
    logger(`[Renderer] ${message}`);
  });

  // Custom Network Agents for better connection management
  const httpAgent = new http.Agent({ keepAlive: true, timeout: 60000 });
  (httpAgent as any).freeSocketTimeout = 30000;
  
  const httpsAgent = new https.Agent({ keepAlive: true, timeout: 60000, rejectUnauthorized: false });
  (httpsAgent as any).freeSocketTimeout = 30000;

  // IPTV Proxy Handler with Retry Logic
  ipcMain.handle('iptv-request', async (_event, config) => {
    const action = config.params?.action || 'auth';
    let retries = 0;
    const maxRetries = 1;

    const executeRequest = async (): Promise<any> => {
      try {
        const response = await axios({
          ...config,
          httpAgent,
          httpsAgent,
          timeout: 120000, // Increased to 120s for huge playlists
          decompress: true,
          maxContentLength: Infinity,
          maxBodyLength: Infinity,
          headers: {
            'Accept': '*/*',
            'Accept-Language': 'en-US,en;q=0.9',
            'Connection': 'keep-alive',
            'User-Agent': BROWSER_UA,
            ...config.headers
          }
        });
        
        const isArray = Array.isArray(response.data);
        const itemCount = isArray ? response.data.length : 'N/A';
        log.info(`[IPC API Success] ${action} | Status: ${response.status} | Count: ${itemCount}`);
        
        if (!isArray && action.startsWith('get_')) {
            log.warn(`[IPC API Warning] ${action} did not return an array. Check credentials or account status.`);
        }
        
        return { data: response.data, status: response.status };
      } catch (error: any) {
        // Handle Socket Hang Up and common transient errors with a single retry
        const isSocketError = error.code === 'ECONNRESET' || error.message?.includes('socket hang up');
        const isTimeout = error.code === 'ECONNABORTED' || error.message?.includes('timeout');
        
        if ((isSocketError || isTimeout) && retries < maxRetries) {
          retries++;
          log.warn(`[IPC API Retry] ${action} failed (${error.code || error.message}). Retrying ${retries}/${maxRetries}...`);
          // Small delay before retry
          await new Promise(resolve => setTimeout(resolve, 1000));
          return executeRequest();
        }

        if (error.code === 'ECONNABORTED' || error.message === 'aborted') {
          log.error(`[IPC API Timeout/Abort] ${action} failed: Request took too long or was cancelled.`);
        } else {
          const status = error.response?.status;
          const message = error.response?.data?.message || error.message || 'Network request failed';
          log.error(`[IPC API Error] ${action} failed (${status || 'no status'}):`, message);
        }
        
        const status = error.response?.status;
        const message = error.response?.data?.message || error.message;
        const finalMessage = status ? `[Status ${status}] ${message}` : message;
        throw new Error(finalMessage);
      }
    };

    return executeRequest();
  });

  // Disk Cache Handlers
  ipcMain.handle('iptv-save-cache', async (_event, { key, data }) => {
    try {
      const { writeFileSync, mkdirSync } = await import('fs');
      const cacheDir = join(app.getPath('userData'), 'iptv_cache');
      mkdirSync(cacheDir, { recursive: true });
      const filePath = join(cacheDir, `${key}.json`);
      writeFileSync(filePath, JSON.stringify(data));
      return { success: true };
    } catch (error: any) {
      console.error(`[Cache Save Error] ${key} failed:`, error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('iptv-load-cache', async (_event, key) => {
    try {
      const { readFileSync, existsSync } = await import('fs');
      const filePath = join(app.getPath('userData'), 'iptv_cache', `${key}.json`);
      if (!existsSync(filePath)) return null;
      const data = readFileSync(filePath, 'utf8');
      return JSON.parse(data);
    } catch (error: any) {
      console.error(`[Cache Load Error] ${key} failed:`, error.message);
      return null;
    }
  });

  // Persistent Settings Handlers (survives app updates/reinstalls better than localStorage)
  ipcMain.handle('iptv-save-settings', async (_event, data) => {
    try {
      const { writeFileSync, mkdirSync } = await import('fs');
      const configDir = join(app.getPath('userData'), 'iptv_config');
      mkdirSync(configDir, { recursive: true });
      const filePath = join(configDir, 'settings.json');
      // data is expected to be an object here
      writeFileSync(filePath, JSON.stringify(data, null, 2));
      return { success: true };
    } catch (error: any) {
      log.error('[Settings Save Error]', error.message);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('iptv-load-settings', async () => {
    try {
      const { readFileSync, existsSync } = await import('fs');
      const filePath = join(app.getPath('userData'), 'iptv_config', 'settings.json');
      if (!existsSync(filePath)) return null;
      const data = readFileSync(filePath, 'utf8');
      return JSON.parse(data);
    } catch (error: any) {
      log.error('[Settings Load Error]', error.message);
      return null;
    }
  });

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  ipcMain.on('open-external', (_event, url) => {
    shell.openExternal(url);
  });

  ipcMain.handle('get-version', () => {
    return app.getVersion()
  })

  ipcMain.handle('get-logs', async () => {
    try {
      const { readFileSync, existsSync } = await import('fs');
      const logPath = log.transports.file.getFile().path;
      if (existsSync(logPath)) {
        return readFileSync(logPath, 'utf8');
      }
      return 'Log file not found.';
    } catch (error: any) {
      return `Error reading logs: ${error.message}`;
    }
  });

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })

  // Auto-Update Handlers
  ipcMain.handle('check-for-updates', async () => {
    try {
      console.log('[Updater] Checking for updates...')
      return await autoUpdater.checkForUpdates()
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error)
      console.error('[Updater Error] Check failed:', msg)
      throw error
    }
  })

  ipcMain.handle('download-update', async () => {
    try {
      console.log('[Updater] Starting download...')
      return await autoUpdater.downloadUpdate()
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error)
      console.error('[Updater Error] Download failed:', msg)
      throw error
    }
  })

  ipcMain.handle('install-update', () => {
    try {
      console.log('[Updater] Quitting and installing...')
      autoUpdater.quitAndInstall()
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error)
      console.error('[Updater Error] Install failed:', msg)
    }
  })

  // Auto-Update Events
  autoUpdater.on('checking-for-update', () => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('update-status', 'checking')
  })

  autoUpdater.on('update-available', (info) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('update-status', 'available', info)
  })

  autoUpdater.on('update-not-available', () => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('update-status', 'not-available')
  })

  autoUpdater.on('error', (err) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('update-status', 'error', err.message)
  })

  autoUpdater.on('download-progress', (progressObj) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('update-status', 'downloading', progressObj)
  })

  autoUpdater.on('update-downloaded', () => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('update-status', 'downloaded')
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
