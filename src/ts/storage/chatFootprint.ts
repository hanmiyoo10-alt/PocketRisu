import { canon, utf8ByteLength } from './chatFingerprint'

export type ChatFootprintSample = {
    canonicalBytes: number
    messageCount: number
    sampledAt: number
}

const samples = new Map<string, ChatFootprintSample>()
function footprintKey(chaId: string, chatId: string): string {
    return `${chaId}\u0000${chatId}`
}

/**
 * Exact UTF-8 byte length of the canonical chat representation, while reusing
 * the already-computed canonical byte length of chat.message.
 *
 * This deliberately avoids canonicalizing the message array a second time.
 */
export function canonicalChatByteLength(
    chat: object,
    messageArrayCanonicalBytes: number,
): number {
    const record = chat as Record<string, unknown>
    const keys = Object.keys(record).sort()
    let bytes = 2 // {}
    let first = true

    for (const key of keys) {
        const value = record[key]
        if (value === undefined || value === null || typeof value === 'function') continue

        if (!first) bytes += 1 // comma
        bytes += utf8ByteLength(JSON.stringify(key))
        bytes += 1 // colon
        bytes += key === 'message' && Array.isArray(value)
            ? messageArrayCanonicalBytes
            : utf8ByteLength(canon(value))
        first = false
    }

    return bytes
}

export function recordChatFootprint(
    chaId: string,
    chatId: string,
    sample: ChatFootprintSample,
): void {
    if (!chaId || !chatId) return
    samples.set(footprintKey(chaId, chatId), {
        canonicalBytes: Math.max(0, Math.round(sample.canonicalBytes)),
        messageCount: Math.max(0, Math.round(sample.messageCount)),
        sampledAt: Math.max(0, Math.round(sample.sampledAt)),
    })
}

export function getChatFootprint(chaId: string, chatId: string): ChatFootprintSample | null {
    if (!chaId || !chatId) return null
    return samples.get(footprintKey(chaId, chatId)) ?? null
}

export function resetChatFootprintsForTest(): void {
    samples.clear()
}
