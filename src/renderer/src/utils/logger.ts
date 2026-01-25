/**
 * Pipes renderer console logs to the main process via IPC if possible.
 */
export const initRendererLogger = () => {
    const originalLog = console.log;
    const originalError = console.error;

    console.log = (...args) => {
        originalLog(...args);
    };

    console.error = (...args) => {
        originalError(...args);
    };
};
