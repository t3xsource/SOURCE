import { BrowserWindow, Menu, Tray, app, nativeImage, shell } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { IPC } from '@shared/ipc'
import { registerIpc, broadcast } from './ipc'
import { settingsService } from './services/settings'
import { downloads } from './services/downloads'
import { library } from './services/library'

const isDev = !app.isPackaged

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false

/** Resolves a runtime asset both in development and inside the packaged app. */
function resourcePath(filename: string): string {
  const base = app.isPackaged ? process.resourcesPath : join(__dirname, '../../resources')
  return join(base, filename)
}

function createWindow(): void {
  const settings = settingsService.get()

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1040,
    minHeight: 680,
    show: false,
    frame: false,
    roundedCorners: true,
    backgroundColor: '#08080a',
    title: 'SOURCE',
    icon: resourcePath('icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      webSecurity: true
    }
  })

  Menu.setApplicationMenu(null)

  if (settings.general.launchMaximized) mainWindow.maximize()

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
    const state = {
      maximized: mainWindow?.isMaximized() ?? false,
      fullScreen: mainWindow?.isFullScreen() ?? false,
      focused: mainWindow?.isFocused() ?? false
    }
    broadcast(IPC.windowState, state)
  })

  const sendWindowState = (): void => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    broadcast(IPC.windowState, {
      maximized: mainWindow.isMaximized(),
      fullScreen: mainWindow.isFullScreen(),
      focused: mainWindow.isFocused()
    })
  }

  mainWindow.on('maximize', sendWindowState)
  mainWindow.on('unmaximize', sendWindowState)
  mainWindow.on('enter-full-screen', sendWindowState)
  mainWindow.on('leave-full-screen', sendWindowState)
  mainWindow.on('focus', sendWindowState)
  mainWindow.on('blur', sendWindowState)

  mainWindow.on('close', (event) => {
    const minimizeToTray = settingsService.get().general.minimizeToTray
    if (!quitting && minimizeToTray) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // External links always open in the user's own browser; nothing opens in-app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const current = mainWindow?.webContents.getURL() ?? ''
    if (url !== current && /^https?:/i.test(url)) {
      event.preventDefault()
      void shell.openExternal(url)
    }
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (isDev && devUrl) {
    void mainWindow.loadURL(devUrl)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function createTray(): void {
  const iconFile = resourcePath('tray.png')
  if (!existsSync(iconFile)) return
  const image = nativeImage.createFromPath(iconFile)
  if (image.isEmpty()) return

  tray = new Tray(image)
  tray.setToolTip('SOURCE')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'Open SOURCE',
        click: () => {
          if (!mainWindow) createWindow()
          mainWindow?.show()
          mainWindow?.focus()
        }
      },
      {
        label: 'Show downloads',
        click: () => {
          mainWindow?.show()
          mainWindow?.focus()
          mainWindow?.webContents.send('navigate', 'library')
        }
      },
      { type: 'separator' },
      {
        label: 'Quit SOURCE',
        click: () => {
          quitting = true
          app.quit()
        }
      }
    ])
  )

  tray.on('click', () => {
    if (!mainWindow) return
    if (mainWindow.isVisible()) mainWindow.hide()
    else {
      mainWindow.show()
      mainWindow.focus()
    }
  })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    registerIpc(() => mainWindow)
    createWindow()
    createTray()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
      else mainWindow?.show()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('before-quit', () => {
    quitting = true
    settingsService.flush()
    downloads.flush()
    library.flush()
  })
}
