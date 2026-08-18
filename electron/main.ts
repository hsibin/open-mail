import { app, BrowserWindow, ipcMain, shell, dialog } from 'electron';
import path from 'node:path';
import { autoUpdater } from 'electron-updater';
import { Database } from './db/database';
import { ImapService } from './mail/imap';
import { SmtpService } from './mail/smtp';
import { Pop3Service } from './mail/pop3';
import { registerIpcHandlers } from './ipc';

let mainWindow: BrowserWindow | null = null;
let db: Database;
let imapService: ImapService;
let smtpService: SmtpService;
let pop3Service: Pop3Service;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'Open Mail',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  // Load the app
  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Open external links in browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

async function initServices() {
  const userDataPath = app.getPath('userData');
  db = new Database(path.join(userDataPath, 'openmail.db'));
  imapService = new ImapService(db);
  smtpService = new SmtpService();
  pop3Service = new Pop3Service(db);

  registerIpcHandlers({
    db,
    imapService,
    smtpService,
    pop3Service,
    getMainWindow: () => mainWindow
  });
}

app.whenReady().then(async () => {
  await initServices();
  createWindow();

  // Auto update
  if (!process.env.VITE_DEV_SERVER_URL) {
    autoUpdater.checkForUpdatesAndNotify();
  }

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

// Auto updater events
autoUpdater.on('update-available', () => {
  mainWindow?.webContents.send('update:available');
});

autoUpdater.on('update-downloaded', () => {
  mainWindow?.webContents.send('update:downloaded');
});

ipcMain.handle('app:quit', () => {
  app.quit();
});

ipcMain.handle('app:restart', () => {
  autoUpdater.quitAndInstall();
});

ipcMain.handle('app:get-version', () => {
  return app.getVersion();
});

ipcMain.handle('dialog:select-attachments', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openFile', 'multiSelections']
  });
  return result.filePaths;
});