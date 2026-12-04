const { AsyncLocalStorage } = require('async_hooks');

const contexts = new AsyncLocalStorage();
let initializing = false;
const bootStartLogs = () => { initializing = true; };
const bootCompleteLogs = () => { initializing = false; };
const canFilterDebug = () => !initializing && !contextDebug().noFilter;
const contextDebug = () => contexts.getStore() ?? {};
const withContextDebug = (data, run) => contexts.run(
    { ...contextDebug(), ...data }, run
);

module.exports = {
    withContextDebug, contextDebug, bootStartLogs, bootCompleteLogs, canFilterDebug
};
