import type { SandboxCallbackCreateCounts, SandboxHostDiagnosticSnapshot } from './factory'

export type V3RuntimeTelemetryInput = {
    scriptChars: number
    host: SandboxHostDiagnosticSnapshot
}

export type ActiveConversationFootprintTelemetry = {
    known: boolean
    canonicalBytes: number | null
    sampledMessages: number | null
    currentMessages: number | null
    sampleAgeMs: number | null
    hydrated: boolean
}

export type V3RuntimeTelemetrySnapshot = {
    version: 3
    sequence: number
    event: string
    visibility: string
    instanceCount: number
    iframeCount: number
    aggregateScriptChars: number
    remoteInstances: number
    pendingCallbacks: number
    abortControllers: number
    callbackWrappers: number
    callbackWrapperCreates: SandboxCallbackCreateCounts
    callbackWrapperHostTop3: number[]
    remoteInstanceHostTop3: number[]
    activeStreams: number
    activeConversationKnown: boolean
    activeConversationCanonicalBytes: number | null
    activeConversationSampledMessages: number | null
    activeConversationCurrentMessages: number | null
    activeConversationSampleAgeMs: number | null
    activeConversationHydrated: boolean
}

export function v3RuntimeTelemetryLogMessage(sequence: number, event: string): string {
    return `V3 runtime lifecycle snapshot #${sequence}: ${event}`
}

export function buildV3RuntimeTelemetrySnapshot(
    sequence: number,
    event: string,
    visibility: string,
    instances: V3RuntimeTelemetryInput[],
    activeConversation: ActiveConversationFootprintTelemetry = {
        known: false,
        canonicalBytes: null,
        sampledMessages: null,
        currentMessages: null,
        sampleAgeMs: null,
        hydrated: false,
    },
): V3RuntimeTelemetrySnapshot {
    const total = (key: keyof SandboxHostDiagnosticSnapshot) =>
        instances.reduce((sum, instance) => sum + Number(instance.host[key] || 0), 0)
    const top3 = (key: 'callbackWrappers' | 'remoteInstances') => {
        const values = instances
            .map(instance => Math.max(0, Number(instance.host[key] || 0)))
            .sort((a, b) => b - a)
            .slice(0, 3)
        while (values.length < 3) values.push(0)
        return values
    }
    const callbackWrapperCreates = instances.reduce<SandboxCallbackCreateCounts>(
        (sum, instance) => {
            for (const key of Object.keys(sum) as (keyof SandboxCallbackCreateCounts)[]) {
                sum[key] += Number(instance.host.callbackWrapperCreates[key] || 0)
            }
            return sum
        },
        {
            event: 0,
            ui: 0,
            provider: 0,
            pipeline: 0,
            observer: 0,
            channel: 0,
            unload: 0,
            other: 0,
        },
    )

    return {
        version: 3,
        sequence,
        event,
        visibility,
        instanceCount: instances.length,
        iframeCount: instances.filter(instance => instance.host.iframeConnected).length,
        aggregateScriptChars: instances.reduce((sum, instance) => sum + Math.max(0, instance.scriptChars || 0), 0),
        remoteInstances: total('remoteInstances'),
        pendingCallbacks: total('pendingCallbacks'),
        abortControllers: total('abortControllers'),
        callbackWrappers: total('callbackWrappers'),
        callbackWrapperCreates,
        callbackWrapperHostTop3: top3('callbackWrappers'),
        remoteInstanceHostTop3: top3('remoteInstances'),
        activeStreams: total('activeStreams'),
        activeConversationKnown: activeConversation.known === true,
        activeConversationCanonicalBytes: activeConversation.canonicalBytes,
        activeConversationSampledMessages: activeConversation.sampledMessages,
        activeConversationCurrentMessages: activeConversation.currentMessages,
        activeConversationSampleAgeMs: activeConversation.sampleAgeMs,
        activeConversationHydrated: activeConversation.hydrated === true,
    }
}
