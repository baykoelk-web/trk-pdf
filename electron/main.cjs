const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

let mainWindow = null;
let pendingPdfPath = null;

function extractPdfArg(argv) {
  for (const arg of argv) {
    if (
      typeof arg === 'string' &&
      arg.toLowerCase().endsWith('.pdf') &&
      fs.existsSync(arg)
    ) {
      return arg;
    }
  }
  return null;
}

function readPdfPayload(filePath) {
  try {
    const buffer = fs.readFileSync(filePath);
    return {
      name: path.basename(filePath),
      bytes: new Uint8Array(buffer),
    };
  } catch {
    return null;
  }
}

function sendPdfToWindow(filePath) {
  const payload = readPdfPayload(filePath);
  if (!payload) return;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('sayfa:open-pdf', payload);
  }
}

async function openFileDialogAndSend() {
  if (!mainWindow || mainWindow.isDestroyed()) return [];
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'PDF Belgesi Aç',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'PDF Belgeleri', extensions: ['pdf'] }],
  });

  if (result.canceled || !result.filePaths.length) return [];

  const payloads = [];
  for (const filePath of result.filePaths) {
    const payload = readPdfPayload(filePath);
    if (payload) {
      payloads.push(payload);
    }
  }
  return payloads;
}

function createAppMenu() {
  const template = [
    {
      label: 'Dosya',
      submenu: [
        {
          label: 'PDF Aç...',
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            const files = await openFileDialogAndSend();
            for (const file of files) {
              if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('sayfa:open-pdf', file);
              }
            }
          },
        },
        { type: 'separator' },
        { label: 'Çıkış', role: 'quit' },
      ],
    },
    {
      label: 'Düzen',
      submenu: [
        { label: 'Kopyala', role: 'copy' },
        { label: 'Tümünü Seç', role: 'selectAll' },
      ],
    },
    {
      label: 'Görünüm',
      submenu: [
        { label: 'Yeniden Yükle', role: 'reload' },
        { type: 'separator' },
        { label: 'Tam Ekran', role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Pencere',
      submenu: [
        { label: 'Simge Durumuna Küçült', role: 'minimize' },
        { label: 'Kapat', role: 'close' },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    title: 'Sayfa — PDF Okuyucu',
    backgroundColor: '#F8F9FA',
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (app.isPackaged) {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  } else {
    const devUrl = process.env.ELECTRON_DEV_URL || 'http://localhost:3000';
    mainWindow.loadURL(devUrl);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Single-instance lock so double-clicking a .pdf opens it in the running window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  pendingPdfPath = extractPdfArg(process.argv.slice(1));

  app.on('second-instance', (_event, commandLine) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    const pdfArg = extractPdfArg(commandLine);
    if (pdfArg) {
      sendPdfToWindow(pdfArg);
    }
  });

  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    if (filePath.toLowerCase().endsWith('.pdf')) {
      if (mainWindow && !mainWindow.isDestroyed()) {
        sendPdfToWindow(filePath);
      } else {
        pendingPdfPath = filePath;
      }
    }
  });

  ipcMain.handle('sayfa:consume-pending-pdf', () => {
    if (!pendingPdfPath) return null;
    const filePath = pendingPdfPath;
    pendingPdfPath = null;
    return readPdfPayload(filePath);
  });

  ipcMain.handle('sayfa:open-pdf-dialog', async () => {
    return openFileDialogAndSend();
  });

  app.whenReady().then(() => {
    createAppMenu();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
