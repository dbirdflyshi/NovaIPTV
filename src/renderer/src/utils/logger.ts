/**
 * Pipes renderer console logs to the main process via IPC if possible.
 */
export const initRendererLogger = () => {
    const originalLog = console.log;
    const originalError = console.error;
    const originalWarn = console.warn;
    const originalInfo = console.info;

    const sendToMain = (level: string, ...args: any[]) => {
        // @ts-ignore
        if (window.electron && window.electron.ipcRenderer) {
            try {
                const message = args.map(arg => {
                    if (typeof arg === 'object') return JSON.stringify(arg);
                    return String(arg);
                }).join(' ');
                // @ts-ignore
                window.electron.ipcRenderer.send('renderer-log', { level, message });
            } catch (e) {
                // Ignore errors during logging itself
            }
        }
    };

    console.log = (...args) => {
        originalLog(...args);
        sendToMain('info', ...args);
    };

    console.error = (...args) => {
        originalError(...args);
        sendToMain('error', ...args);
    };

    console.warn = (...args) => {
        originalWarn(...args);
        sendToMain('warn', ...args);
    };

    console.info = (...args) => {
        originalInfo(...args);
        sendToMain('info', ...args);
    };
};
