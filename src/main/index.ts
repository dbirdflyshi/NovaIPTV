import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { autoUpdater } from 'electron-updater'
import log from 'electron-log'
import axios from 'axios'
import http from 'http'
import https from 'https'
import { spawn, ChildProcess } from 'child_process'
import icon from '../../resources/icon.png?asset'

autoUpdater.logger = log
if (autoUpdater.logger && 'transports' in autoUpdater.logger) {
  ;(autoUpdater.logger as any).transports.file.level = 'info'
}

// VLC-like User-Agent - works better with IPTV providers than browser UA
const BROWSER_UA = 'VLC/3.0.20 LibVLC/3.0.20'

// Override console with electron-log
Object.assign(console, log.functions)
log.transports.file.level = 'info'
log.info('[Main] Logger initialized. version:', app.getVersion())

// Essential network switches for Windows IPTV stability
app.commandLine.appendSwitch('disable-features', 'Autofill')
app.commandLine.appendSwitch('disable-features', 'AutoupgradeMixedContent')
app.commandLine.appendSwitch('disable-features', 'BlockInsecurePrivateNetworkRequests')
app.commandLine.appendSwitch('disable-site-isolation-trials')
app.commandLine.appendSwitch('ignore-certificate-errors')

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
      const { url: urlString, requestHeaders } = details
      if (!urlString.startsWith('http')) return callback({ requestHeaders })

      const url = new URL(urlString)

      // 1. Handle API Auth Requests (Panel data)
      if (
        url.pathname.endsWith('/player_api.php') ||
        url.pathname.endsWith('/xmltv.php') ||
        url.pathname.endsWith('/get.php')
      ) {
        requestHeaders['User-Agent'] = BROWSER_UA
        return callback({ requestHeaders })
      }

      // 2. Comprehensive Stream Detection (HLS/TS/Segments)
      // Catch numeric IDs, typical extensions, and keywords
      const isStreamRequest =
        url.pathname.match(
          /\.(ts|m3u8|mp4|mkv|avi|aac|m4s|m4a|m4v|key)$|segment|chunk|video|audio|stream/i
        ) ||
        url.pathname.match(/\/\d+(\.(ts|mp4|mkv))?$/) || // Numeric IDs typically found in Xtream Codes
        url.pathname.includes('/live/') ||
        url.pathname.includes('/movie/') ||
        url.pathname.includes('/series/') ||
        url.pathname.includes('/hls/') ||
        url.pathname.includes('/mpegts/') ||
        url.searchParams.has('token')

      if (isStreamRequest && !url.pathname.endsWith('.php')) {
        // Minimal header modification - only set User-Agent like VLC/Smarters do
        // Don't delete headers - that can trigger anti-bot detection
        requestHeaders['User-Agent'] = BROWSER_UA

        return callback({ requestHeaders })
      }

      callback({ requestHeaders })
    }
  )

  mainWindow.webContents.session.webRequest.onHeadersReceived(
    { urls: ['*://*/*'] },
    (details, callback) => {
      const { url: urlString, responseHeaders } = details
      if (!urlString.startsWith('http') || !responseHeaders) return callback({ responseHeaders })

      const url = new URL(urlString)

      // Apply same unified filter for response stabilization
      const isStreamResponse =
        (url.pathname.match(/\.(ts|m3u8|mp4|aac|m4s|m4a|m4v)$|segment|chunk/i) ||
          url.pathname.includes('/live/') ||
          url.pathname.includes('/movie/') ||
          url.pathname.includes('/series/') ||
          url.pathname.includes('/hls/') ||
          url.pathname.includes('/mpegts/')) &&
        !url.pathname.endsWith('.php')

      if (isStreamResponse) {
        // Force CORS bypass for the renderer
        responseHeaders['Access-Control-Allow-Origin'] = ['*']
        responseHeaders['Access-Control-Allow-Methods'] = ['GET, OPTIONS']
        responseHeaders['Access-Control-Allow-Headers'] = ['*']
        responseHeaders['Access-Control-Expose-Headers'] = ['*']

        // Remove restrictive security headers that might block the renderer
        delete responseHeaders['Content-Security-Policy']
        delete responseHeaders['X-Content-Type-Options']
        delete responseHeaders['X-Frame-Options']
      }

      callback({ responseHeaders })
    }
  )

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
    const logger = (log as any)[level] || log.info
    logger(`[Renderer] ${message}`)
  })

  // Custom Network Agents for better connection management
  const httpAgent = new http.Agent({ keepAlive: true, timeout: 60000 })
  ;(httpAgent as any).freeSocketTimeout = 30000

  const httpsAgent = new https.Agent({ keepAlive: true, timeout: 60000, rejectUnauthorized: false })
  ;(httpsAgent as any).freeSocketTimeout = 30000

  // VOD Streaming Proxy Server - serves video content from localhost to bypass CORS
  let proxyPort = 47842
  const proxyServer = http.createServer(async (req, res) => {
    const targetUrl = req.url?.slice(1) // Remove leading /
    if (!targetUrl) {
      res.writeHead(400)
      res.end('Missing URL')
      return
    }

    try {
      const decodedUrl = decodeURIComponent(targetUrl)
      log.info(`[VOD Proxy] Proxying: ${decodedUrl}`)

      const urlObj = new URL(decodedUrl)
      const isHttps = urlObj.protocol === 'https:'
      const lib = isHttps ? https : http
      const agent = isHttps ? httpsAgent : httpAgent

      // Parse range header for seeking support
      const rangeHeader = req.headers.range

      const proxyReq = lib.request(
        decodedUrl,
        {
          method: 'GET',
          agent,
          headers: {
            'User-Agent': BROWSER_UA,
            'Accept': '*/*',
            'Accept-Encoding': 'identity',
            'Referer': `${urlObj.protocol}//${urlObj.host}/`,
            ...(rangeHeader ? { 'Range': rangeHeader } : {})
          }
        },
        (proxyRes) => {
          // Build response headers, filtering out undefined values
          const headers: Record<string, string | number> = {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': '*',
            'Access-Control-Expose-Headers': '*',
            'Content-Type': proxyRes.headers['content-type'] || 'video/mp4',
            'Accept-Ranges': 'bytes'
          }
          
          // Only add Content-Length if present
          if (proxyRes.headers['content-length']) {
            headers['Content-Length'] = proxyRes.headers['content-length']
          }
          
          // Forward content-range for seeking
          if (proxyRes.headers['content-range']) {
            headers['Content-Range'] = proxyRes.headers['content-range']
          }

          res.writeHead(proxyRes.statusCode || 200, headers)
          proxyRes.pipe(res)
        }
      )

      proxyReq.on('error', (err) => {
        log.error(`[VOD Proxy] Request error: ${err.message}`)
        if (!res.headersSent) {
          res.writeHead(502)
          res.end('Proxy error')
        }
      })

      proxyReq.end()
    } catch (err: any) {
      log.error(`[VOD Proxy] Error: ${err.message}`)
      if (!res.headersSent) {
        res.writeHead(500)
        res.end('Server error')
      }
    }
  })

  proxyServer.listen(proxyPort, '127.0.0.1', () => {
    log.info(`[VOD Proxy] Server running on http://127.0.0.1:${proxyPort}`)
  })

  proxyServer.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      proxyPort++
      log.info(`[VOD Proxy] Port in use, trying ${proxyPort}`)
      proxyServer.listen(proxyPort, '127.0.0.1')
    }
  })

  // IPC handler to get proxy URL
  ipcMain.handle('get-proxy-url', (_event, originalUrl: string) => {
    return `http://127.0.0.1:${proxyPort}/${encodeURIComponent(originalUrl)}`
  })

  // IPTV Proxy Handler with Retry Logic
  ipcMain.handle('iptv-request', async (_event, config) => {
    const action = config.params?.action || 'stream'
    const isStreamRequest = config.responseType === 'arraybuffer' || 
                            config.url?.match(/\.(ts|m3u8|m4s)(\?|$)/i)
    let retries = 0
    const maxRetries = 1

    const executeRequest = async (): Promise<any> => {
      try {
        // For stream requests, add appropriate headers
        let streamHeaders: Record<string, string> = {}
        if (isStreamRequest && config.url) {
          try {
            const urlObj = new URL(config.url)
            streamHeaders = {
              'Referer': `${urlObj.protocol}//${urlObj.host}/`,
              'Accept': '*/*',
              'Accept-Encoding': 'identity;q=1, *;q=0',
              'Range': 'bytes=0-'
            }
            // Remove Origin for segment requests - some providers reject it
          } catch (e) {}
        }

        const response = await axios({
          ...config,
          httpAgent,
          httpsAgent,
          timeout: isStreamRequest ? 30000 : 120000,
          responseType: config.responseType || 'json',
          decompress: true,
          maxContentLength: Infinity,
          maxBodyLength: Infinity,
          headers: {
            Accept: '*/*',
            'Accept-Language': 'en-US,en;q=0.9',
            Connection: 'keep-alive',
            'User-Agent': BROWSER_UA,
            ...streamHeaders,
            ...config.headers
          }
        })

        // For stream requests, log m3u8 manifests for debugging
        if (isStreamRequest) {
          if (config.url?.includes('.m3u8')) {
            log.info(`[HLS Manifest] Loaded: ${config.url}`)
            // Log first 500 chars of manifest to see segment URLs
            if (typeof response.data === 'string') {
              log.info(`[HLS Manifest Content] ${response.data.substring(0, 800)}`)
            }
            // Log Set-Cookie headers if present
            const setCookie = response.headers['set-cookie']
            if (setCookie) {
              log.info(`[HLS Manifest] Set-Cookie: ${JSON.stringify(setCookie)}`)
            }
          }
          return { data: response.data, status: response.status }
        }

        const isArray = Array.isArray(response.data)
        const itemCount = isArray ? response.data.length : 'N/A'
        log.info(`[IPC API Success] ${action} | Status: ${response.status} | Count: ${itemCount}`)

        if (!isArray && action.startsWith('get_')) {
          log.warn(
            `[IPC API Warning] ${action} did not return an array. Check credentials or account status.`
          )
        }

        return { data: response.data, status: response.status }
      } catch (error: any) {
        // Handle Socket Hang Up and common transient errors with a single retry
        const isSocketError =
          error.code === 'ECONNRESET' || error.message?.includes('socket hang up')
        const isTimeout = error.code === 'ECONNABORTED' || error.message?.includes('timeout')

        if ((isSocketError || isTimeout) && retries < maxRetries) {
          retries++
          if (!isStreamRequest) {
            log.warn(
              `[IPC API Retry] ${action} failed (${error.code || error.message}). Retrying ${retries}/${maxRetries}...`
            )
          }
          // Small delay before retry
          await new Promise((resolve) => setTimeout(resolve, 500))
          return executeRequest()
        }

        if (!isStreamRequest) {
          if (error.code === 'ECONNABORTED' || error.message === 'aborted') {
            log.error(
              `[IPC API Timeout/Abort] ${action} failed: Request took too long or was cancelled.`
            )
          } else {
            const status = error.response?.status
            const message = error.response?.data?.message || error.message || 'Network request failed'
            log.error(`[IPC API Error] ${action} failed (${status || 'no status'}):`, message)
          }
        }

        const status = error.response?.status
        const message = error.response?.data?.message || error.message
        const finalMessage = status ? `[Status ${status}] ${message}` : message
        throw new Error(finalMessage)
      }
    }

    return executeRequest()
  })

  // Disk Cache Handlers
  ipcMain.handle('iptv-save-cache', async (_event, { key, data }) => {
    try {
      const { writeFileSync, mkdirSync } = await import('fs')
      const cacheDir = join(app.getPath('userData'), 'iptv_cache')
      mkdirSync(cacheDir, { recursive: true })
      const filePath = join(cacheDir, `${key}.json`)
      writeFileSync(filePath, JSON.stringify(data))
      return { success: true }
    } catch (error: any) {
      console.error(`[Cache Save Error] ${key} failed:`, error.message)
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('iptv-load-cache', async (_event, key) => {
    try {
      const { readFileSync, existsSync } = await import('fs')
      const filePath = join(app.getPath('userData'), 'iptv_cache', `${key}.json`)
      if (!existsSync(filePath)) return null
      const data = readFileSync(filePath, 'utf8')
      return JSON.parse(data)
    } catch (error: any) {
      console.error(`[Cache Load Error] ${key} failed:`, error.message)
      return null
    }
  })

  // Persistent Settings Handlers (survives app updates/reinstalls better than localStorage)
  ipcMain.handle('iptv-save-settings', async (_event, data) => {
    try {
      const { writeFileSync, mkdirSync } = await import('fs')
      const configDir = join(app.getPath('userData'), 'iptv_config')
      mkdirSync(configDir, { recursive: true })
      const filePath = join(configDir, 'settings.json')
      // data is expected to be an object here
      writeFileSync(filePath, JSON.stringify(data, null, 2))
      return { success: true }
    } catch (error: any) {
      log.error('[Settings Save Error]', error.message)
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('iptv-load-settings', async () => {
    try {
      const { readFileSync, existsSync } = await import('fs')
      const filePath = join(app.getPath('userData'), 'iptv_config', 'settings.json')
      if (!existsSync(filePath)) return null
      const data = readFileSync(filePath, 'utf8')
      return JSON.parse(data)
    } catch (error: any) {
      log.error('[Settings Load Error]', error.message)
      return null
    }
  })

  // External Player Support (mpv/ffplay for HLS streams)
  let externalPlayer: ChildProcess | null = null

  ipcMain.handle('play-external', async (_event, config: { url: string; title?: string }) => {
    try {
      // Kill any existing player
      if (externalPlayer) {
        externalPlayer.kill()
        externalPlayer = null
      }

      const { url, title } = config
      log.info(`[External Player] Starting playback: ${url}`)

      // Try mpvnet first (Windows), then mpv, ffplay, vlc
      const mpvnetPath = process.platform === 'win32' 
        ? 'C:\\Users\\dande\\AppData\\Local\\Programs\\mpv.net\\mpvnet.exe'
        : 'mpv'
      
      const players = [
        { cmd: mpvnetPath, args: ['--force-window', '--keep-open=no', `--title=${title || 'Nova IPTV'}`, '--user-agent=' + BROWSER_UA, url] },
        { cmd: 'mpv', args: ['--force-window', '--keep-open=no', `--title=${title || 'Nova IPTV'}`, '--user-agent=' + BROWSER_UA, url] },
        { cmd: 'ffplay', args: ['-hide_banner', '-loglevel', 'warning', '-window_title', title || 'Nova IPTV', '-user_agent', BROWSER_UA, url] },
        { cmd: 'vlc', args: ['--play-and-exit', `--meta-title=${title || 'Nova IPTV'}`, url] }
      ]

      for (const player of players) {
        try {
          // Run detached so GUI apps don't close when Electron's pipe closes
          externalPlayer = spawn(player.cmd, player.args, {
            detached: true,
            stdio: 'ignore',
            windowsHide: false
          })

          // Unref so Node doesn't wait for the child process
          externalPlayer.unref()

          externalPlayer.on('error', (err) => {
            log.warn(`[External Player] ${player.cmd} error:`, err.message)
            externalPlayer = null
          })

          // If spawn didn't throw, player started successfully
          log.info(`[External Player] Started ${player.cmd}`)
          return { success: true, player: player.cmd }
        } catch (e) {
          // Player not found, try next
          continue
        }
      }

      throw new Error('No external player found. Install mpv, ffmpeg, or VLC.')
    } catch (error: any) {
      log.error('[External Player] Failed:', error.message)
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('stop-external', async () => {
    if (externalPlayer) {
      externalPlayer.kill()
      externalPlayer = null
      log.info('[External Player] Stopped')
    }
    return { success: true }
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  ipcMain.on('open-external', (_event, url) => {
    shell.openExternal(url)
  })

  ipcMain.handle('get-version', () => {
    return app.getVersion()
  })

  ipcMain.handle('get-logs', async () => {
    try {
      const { readFileSync, existsSync } = await import('fs')
      const logPath = log.transports.file.getFile().path
      if (existsSync(logPath)) {
        return readFileSync(logPath, 'utf8')
      }
      return 'Log file not found.'
    } catch (error: any) {
      return `Error reading logs: ${error.message}`
    }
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
