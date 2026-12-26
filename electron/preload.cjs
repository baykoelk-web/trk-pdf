const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sayfaDesktop', {
  isElectron: true,
  consumePendingPdf: () => ipcRenderer.invoke('sayfa:consume-pending-pdf'),
  openPdfDialog: () => ipcRenderer.invoke('sayfa:open-pdf-dialog'),
  onOpenPdfFile: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('sayfa:open-pdf', listener);
    return () => {
      ipcRenderer.removeListener('sayfa:open-pdf', listener);
    };
  },
});
