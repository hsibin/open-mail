import { contextBridge, ipcRenderer } from 'electron';

const api = {
  // Accounts
  accounts: {
    list: () => ipcRenderer.invoke('accounts:list'),
    add: (account: any) => ipcRenderer.invoke('accounts:add', account),
    update: (account: any) => ipcRenderer.invoke('accounts:update', account),
    remove: (id: number) => ipcRenderer.invoke('accounts:remove', id),
    test: (config: any) => ipcRenderer.invoke('accounts:test', config)
  },
  // Mail
  mail: {
    sync: (accountId: number) => ipcRenderer.invoke('mail:sync', accountId),
    list: (accountId: number, folder: string, page: number, pageSize: number) =>
      ipcRenderer.invoke('mail:list', accountId, folder, page, pageSize),
    get: (id: number) => ipcRenderer.invoke('mail:get', id),
    send: (options: any) => ipcRenderer.invoke('mail:send', options),
    markRead: (id: number, read: boolean) => ipcRenderer.invoke('mail:mark-read', id, read),
    markFlagged: (id: number, flagged: boolean) => ipcRenderer.invoke('mail:mark-flagged', id, flagged),
    move: (id: number, folder: string) => ipcRenderer.invoke('mail:move', id, folder),
    delete: (id: number) => ipcRenderer.invoke('mail:delete', id),
    search: (query: string, accountId?: number) => ipcRenderer.invoke('mail:search', query, accountId),
    getAttachment: (id: number) => ipcRenderer.invoke('mail:get-attachment', id),
    saveAttachment: (id: number, path: string) => ipcRenderer.invoke('mail:save-attachment', id, path)
  },
  // Folders
  folders: {
    list: (accountId: number) => ipcRenderer.invoke('folders:list', accountId)
  },
  // App
  app: {
    getVersion: () => ipcRenderer.invoke('app:get-version'),
    quit: () => ipcRenderer.invoke('app:quit'),
    restart: () => ipcRenderer.invoke('app:restart'),
    selectAttachments: () => ipcRenderer.invoke('dialog:select-attachments')
  },
  // Events
  onUpdateAvailable: (callback: () => void) => {
    ipcRenderer.on('update:available', callback);
  },
  onUpdateDownloaded: (callback: () => void) => {
    ipcRenderer.on('update:downloaded', callback);
  },
  onSyncProgress: (callback: (data: any) => void) => {
    ipcRenderer.on('sync:progress', (_event, data) => callback(data));
  }
};

contextBridge.exposeInMainWorld('api', api);

export type Api = typeof api;