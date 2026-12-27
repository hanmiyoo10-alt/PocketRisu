'use strict';

const { parentPort } = require('worker_threads');
const { encodeDatabase } = require('./utils.cjs');

parentPort.once('message', (payload) => {
    try {
        const isEnvelope = payload && typeof payload === 'object' && Object.prototype.hasOwnProperty.call(payload, 'fullDb');
        const fullDb = isEnvelope ? payload.fullDb : payload;
        const saveKV = isEnvelope ? payload.saveKV : null;
        const encoded = encodeDatabase(fullDb, saveKV);

        parentPort.postMessage({
            ok: true,
            encoded,
        }, [encoded.buffer]);
    } catch (error) {
        parentPort.postMessage({
            ok: false,
            error: error?.stack || String(error),
        });
    }
});
