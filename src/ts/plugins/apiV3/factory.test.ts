import { afterEach, describe, expect, test, vi } from 'vitest'
import { callbackDiagnosticCategory, SandboxHost } from './factory'

// collectTransferables() checks `instanceof ImageBitmap`, which happy-dom lacks.
if (typeof ImageBitmap === 'undefined') vi.stubGlobal('ImageBitmap', class {})

// A host whose iframe is a stub: callbacks from the plugin come back as
// wrappers that post INVOKE_CALLBACK and wait for CALLBACK_RETURN, which a
// stub never sends — the state of a plugin that was unloaded mid-call.
function hostWithCallback() {
    const host = new SandboxHost({})
    const postMessage = vi.fn()
    ;(host as any).iframe = { contentWindow: { postMessage }, remove: vi.fn() }
    const [callback] = (host as any).deserializeArgs([{ __type: 'CALLBACK_REF', id: 'cb1' }])
    return { host, callback: callback as (...args: any[]) => Promise<unknown>, postMessage }
}

const unhandled: unknown[] = []
const onUnhandled = (reason: unknown) => { unhandled.push(reason) }

afterEach(() => {
    process.off('unhandledRejection', onUnhandled)
    unhandled.length = 0
})

describe('callbackDiagnosticCategory', () => {
    test('maps only fixed API categories and collapses unknown methods to other', () => {
        expect(callbackDiagnosticCategory('CALL_INSTANCE', 'addEventListener')).toBe('event')
        expect(callbackDiagnosticCategory('CALL_INSTANCE', 'removeEventListener')).toBe('other')
        expect(callbackDiagnosticCategory('CALL_ROOT', 'registerSetting')).toBe('ui')
        expect(callbackDiagnosticCategory('CALL_ROOT', 'registerButton')).toBe('ui')
        expect(callbackDiagnosticCategory('CALL_ROOT', 'addProvider')).toBe('provider')
        expect(callbackDiagnosticCategory('CALL_ROOT', 'addRisuChatListener')).toBe('pipeline')
        expect(callbackDiagnosticCategory('CALL_ROOT', 'createMutationObserver')).toBe('observer')
        expect(callbackDiagnosticCategory('CALL_ROOT', 'addPluginChannelListener')).toBe('channel')
        expect(callbackDiagnosticCategory('CALL_ROOT', 'onUnload')).toBe('unload')
        expect(callbackDiagnosticCategory('CALL_ROOT', 'callerControlledUnknownMethod')).toBe('other')
    })
})

describe('SandboxHost.terminate', () => {

    test('reports bounded diagnostic counts without payload data', () => {
        const host = new SandboxHost({})
        ;(host as any).iframe = { isConnected: true, remove: vi.fn() }
        ;(host as any).instanceRegistry.set('a', { secret: 'not exposed' })
        ;(host as any).abortControllers.set('b', new AbortController())
        ;(host as any).callbackWrapperCache.set('c', () => {})
        ;(host as any).pendingCallbacks.set('d', { resolve: () => {}, reject: () => {} })
        ;(host as any).activeStreamCleanups.add(() => {})

        expect(host.getDiagnosticSnapshot()).toEqual({
            iframeConnected: true,
            remoteInstances: 1,
            abortControllers: 1,
            callbackWrappers: 1,
            callbackWrapperCreates: {
                event: 0,
                ui: 0,
                provider: 0,
                pipeline: 0,
                observer: 0,
                channel: 0,
                unload: 0,
                other: 0,
            },
            pendingCallbacks: 1,
            activeStreams: 1,
            terminated: false,
        })
    })
    test('attributes only newly-created callback wrappers to bounded API categories', () => {
        const host = new SandboxHost({})
        ;(host as any).iframe = { isConnected: true, contentWindow: { postMessage: vi.fn() }, remove: vi.fn() }

        ;(host as any).deserializeArgs([{ __type: 'CALLBACK_REF', id: 'event-1' }], [], 'event')
        ;(host as any).deserializeArgs([{ __type: 'CALLBACK_REF', id: 'event-1' }], [], 'ui')
        ;(host as any).deserializeArgs([{ __type: 'CALLBACK_REF', id: 'ui-1' }], [], 'ui')
        ;(host as any).deserializeArgs([{ __type: 'CALLBACK_REF', id: 'other-1' }], [], 'other')

        expect(host.getDiagnosticSnapshot()).toMatchObject({
            callbackWrappers: 3,
            callbackWrapperCreates: {
                event: 1,
                ui: 1,
                provider: 0,
                pipeline: 0,
                observer: 0,
                channel: 0,
                unload: 0,
                other: 1,
            },
        })
    })

    test('rejects a callback still waiting on the iframe', async () => {
        const { host, callback, postMessage } = hostWithCallback()
        const call = callback('x')
        expect(postMessage).toHaveBeenCalledTimes(1)

        host.terminate()

        await expect(call).rejects.toThrow('Sandbox terminated')
    })

    test('fails a callback called after termination without posting it', async () => {
        const { host, callback, postMessage } = hostWithCallback()
        host.terminate()

        await expect(callback('x')).rejects.toThrow('Sandbox terminated')
        expect(postMessage).not.toHaveBeenCalled()
    })

    test('a call nobody awaits does not become an unhandled rejection', async () => {
        process.on('unhandledRejection', onUnhandled)
        const { host, callback } = hostWithCallback()

        callback('pending at terminate')
        host.terminate()
        callback('after terminate')
        await new Promise((r) => setTimeout(r, 10))

        expect(unhandled).toEqual([])
    })
})
