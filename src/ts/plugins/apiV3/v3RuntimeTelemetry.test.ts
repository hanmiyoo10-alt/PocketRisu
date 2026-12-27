import { describe, expect, test } from 'vitest'
import { buildV3RuntimeTelemetrySnapshot, v3RuntimeTelemetryLogMessage } from './v3RuntimeTelemetry'
import type { SandboxHostDiagnosticSnapshot } from './factory'

function host(overrides: Partial<SandboxHostDiagnosticSnapshot> = {}): SandboxHostDiagnosticSnapshot {
    return {
        iframeConnected: true,
        remoteInstances: 0,
        abortControllers: 0,
        callbackWrappers: 0,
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
        pendingCallbacks: 0,
        activeStreams: 0,
        terminated: false,
        ...overrides,
    }
}

describe('buildV3RuntimeTelemetrySnapshot', () => {
    test('aggregates only bounded runtime counts and bytes', () => {
        const snapshot = buildV3RuntimeTelemetrySnapshot(7, 'visibility:hidden', 'hidden', [
            { scriptChars: 100, host: host({ remoteInstances: 2, pendingCallbacks: 3, activeStreams: 1 }) },
            { scriptChars: 250, host: host({ iframeConnected: false, abortControllers: 4, callbackWrappers: 5, callbackWrapperCreates: { event: 3, ui: 1, provider: 0, pipeline: 1, observer: 0, channel: 0, unload: 0, other: 0 } }) },
        ])

        expect(snapshot).toEqual({
            version: 3,
            sequence: 7,
            event: 'visibility:hidden',
            visibility: 'hidden',
            instanceCount: 2,
            iframeCount: 1,
            aggregateScriptChars: 350,
            remoteInstances: 2,
            pendingCallbacks: 3,
            abortControllers: 4,
            callbackWrappers: 5,
            callbackWrapperCreates: {
                event: 3,
                ui: 1,
                provider: 0,
                pipeline: 1,
                observer: 0,
                channel: 0,
                unload: 0,
                other: 0,
            },
            callbackWrapperHostTop3: [5, 0, 0],
            remoteInstanceHostTop3: [2, 0, 0],
            activeStreams: 1,
            activeConversationKnown: false,
            activeConversationCanonicalBytes: null,
            activeConversationSampledMessages: null,
            activeConversationCurrentMessages: null,
            activeConversationSampleAgeMs: null,
            activeConversationHydrated: false,
        })
    })


    test('reports only numeric host concentration without host identity', () => {
        const snapshot = buildV3RuntimeTelemetrySnapshot(8, 'visibility:visible', 'visible', [
            { scriptChars: 1, host: host({ callbackWrappers: 120, remoteInstances: 7 }) },
            { scriptChars: 1, host: host({ callbackWrappers: 900, remoteInstances: 80 }) },
            { scriptChars: 1, host: host({ callbackWrappers: 30, remoteInstances: 5 }) },
            { scriptChars: 1, host: host({ callbackWrappers: 250, remoteInstances: 1000 }) },
        ])

        expect(snapshot.callbackWrapperHostTop3).toEqual([900, 250, 120])
        expect(snapshot.remoteInstanceHostTop3).toEqual([1000, 80, 7])
    })

    test('includes only numeric/boolean active-conversation footprint fields', () => {
        const snapshot = buildV3RuntimeTelemetrySnapshot(
            9,
            'visibility:hidden',
            'hidden',
            [],
            {
                known: true,
                canonicalBytes: 32_400_110,
                sampledMessages: 4_570,
                currentMessages: 4_571,
                sampleAgeMs: 12_345,
                hydrated: true,
            },
        )

        expect(snapshot).toMatchObject({
            version: 3,
            activeConversationKnown: true,
            activeConversationCanonicalBytes: 32_400_110,
            activeConversationSampledMessages: 4_570,
            activeConversationCurrentMessages: 4_571,
            activeConversationSampleAgeMs: 12_345,
            activeConversationHydrated: true,
        })
    })

    test('uses a unique dedupe key for every lifecycle snapshot', () => {
        expect(v3RuntimeTelemetryLogMessage(1, 'visibility:hidden')).not.toBe(
            v3RuntimeTelemetryLogMessage(2, 'visibility:hidden'),
        )
        expect(v3RuntimeTelemetryLogMessage(2, 'visibility:hidden')).not.toBe(
            v3RuntimeTelemetryLogMessage(3, 'visibility:visible'),
        )
    })

    test('contains no plugin or conversation identity/content fields', () => {
        const encoded = JSON.stringify(buildV3RuntimeTelemetrySnapshot(
            1,
            'load-complete',
            'visible',
            [{ scriptChars: 42, host: host() }],
            {
                known: true,
                canonicalBytes: 1234,
                sampledMessages: 12,
                currentMessages: 12,
                sampleAgeMs: 5,
                hydrated: true,
            },
        ))
        expect(encoded).not.toMatch(/plugin|name|scriptText|storage|prompt|chatId|chaId|messageText|content/i)
    })
})
