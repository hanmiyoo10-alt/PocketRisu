import { describe, expect, test } from 'vitest'
import { canon, utf8ByteLength } from './chatFingerprint'
import { CHAT_FOOTPRINT_MAX_ENTRIES, canonicalChatByteLength, getChatFootprint, recordChatFootprint, resetChatFootprintsForTest } from './chatFootprint'

describe('chat footprint', () => {
    test('counts UTF-8 bytes without allocating encoded buffers', () => {
        const cases = ['', 'ascii', '한글', 'hello 🌙', String.fromCharCode(0xd800)]
        for (const text of cases) {
            expect(utf8ByteLength(text)).toBe(new TextEncoder().encode(text).byteLength)
        }
    })

    test('matches canonical UTF-8 byte length without rewalking the message array', () => {
        const chat = {
            id: 'private-id',
            name: '비밀 이름',
            note: '노트',
            message: [
                { role: 'user', data: '안녕' },
                { role: 'char', data: 'hello 🌙' },
            ],
            nullable: null,
        }
        const messageBytes = new TextEncoder().encode(canon(chat.message)).byteLength

        expect(canonicalChatByteLength(chat, messageBytes))
            .toBe(new TextEncoder().encode(canon(chat)).byteLength)
    })

    test('bounds the in-memory identity map', () => {
        resetChatFootprintsForTest()
        for (let i = 0; i < CHAT_FOOTPRINT_MAX_ENTRIES + 5; i++) {
            recordChatFootprint('char', 'chat-' + i, {
                canonicalBytes: i,
                messageCount: i,
                sampledAt: i,
            })
        }
        expect(getChatFootprint('char', 'chat-0')).toBeNull()
        expect(getChatFootprint('char', 'chat-4')).toBeNull()
        expect(getChatFootprint('char', 'chat-5')).not.toBeNull()
        expect(getChatFootprint('char', 'chat-' + (CHAT_FOOTPRINT_MAX_ENTRIES + 4))).not.toBeNull()
    })

    test('keeps identity only in the in-memory lookup key', () => {
        resetChatFootprintsForTest()
        recordChatFootprint('secret-character', 'secret-chat', {
            canonicalBytes: 123,
            messageCount: 4,
            sampledAt: 5,
        })
        const sample = getChatFootprint('secret-character', 'secret-chat')
        expect(sample).toEqual({ canonicalBytes: 123, messageCount: 4, sampledAt: 5 })
        expect(JSON.stringify(sample)).not.toMatch(/secret-character|secret-chat/)
    })
})
