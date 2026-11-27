const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  load: () => ipcRenderer.sendSync('load'),
  save: (j) => ipcRenderer.sendSync('save', j),
  syncDrive: (j, folder) => ipcRenderer.sendSync('syncDrive', j, folder)
});
