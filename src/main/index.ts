import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { autoUpdater } from 'electron-updater'
import log from 'electron-log'
import axios from 'axios'
import icon from '../../resources/icon.png?asset'

autoUpdater.logger = log
if (autoUpdater.logger && 'transports' in autoUpdater.logger) {
  ;(autoUpdater.logger as any).transports.file.level = 'info'
}

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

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

      // 1. Mask User-Agent for EVERYTHING to avoid bot detection/UA blocks
      requestHeaders['User-Agent'] = BROWSER_UA;
      requestHeaders['Accept-Language'] = 'en-US,en;q=0.9';

      // 2. Handle YouTube/Google differently
      if (
        details.url.includes('youtube.com') ||
        details.url.includes('youtube-nocookie.com') ||
        details.url.includes('google.com') ||
        details.url.includes('googlevideo.com')
      ) {
        
        // Force YouTube to think it's playing on its own domain to bypass embed restrictions
        requestHeaders['Origin'] = 'https://www.youtube.com';
        requestHeaders['Referer'] = 'https://www.youtube.com/';
        return callback({ requestHeaders });
      }

      // 3. Handle IPTV Provider Requests (strip security headers)
      if (details.url.includes('localhost') || details.url.includes('127.0.0.1')) {
        return callback({ requestHeaders });
      }

      delete requestHeaders['Origin'];
      delete requestHeaders['Referer'];
      delete requestHeaders['X-Requested-With'];

      callback({ requestHeaders });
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

  // IPTV Proxy Handler
  ipcMain.handle('iptv-request', async (_event, config) => {
    try {
      const response = await axios({
        ...config,
        timeout: 90000, // Increased to 90s for massive VOD/Series lists
        headers: {
          'Accept': '*/*',
          'Accept-Language': 'en-US,en;q=0.9',
          'Connection': 'keep-alive',
          'Sec-Ch-Ua': '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
          'Sec-Ch-Ua-Mobile': '?0',
          'Sec-Ch-Ua-Platform': '"Windows"',
          'Sec-Fetch-Dest': 'empty',
          'Sec-Fetch-Mode': 'cors',
          'Sec-Fetch-Site': 'cross-site',
          ...config.headers,
          'User-Agent': BROWSER_UA
        }
      })
      
      const dataSize = JSON.stringify(response.data).length;
      console.log(`[IPC API Success] ${config.params?.action || 'auth'} | Size: ${(dataSize / 1024 / 1024).toFixed(2)}MB`);
      
      return { data: response.data, status: response.status }
    } catch (error: any) {
      console.error(`[IPC API Error] ${error.config?.url} failed:`, error.message)
      throw new Error(error.response?.data?.message || error.message || 'Network request failed')
    }
  })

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

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  ipcMain.on('open-external', (_event, url) => {
    shell.openExternal(url);
  });

  ipcMain.handle('get-version', () => {
    return app.getVersion()
  })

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
