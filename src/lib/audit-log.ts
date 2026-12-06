import { createHash, randomUUID } from 'node:crypto';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { requestContext } from '@/lib/request-security';

type AuditInput = {
    actor: Pick<DecodedIdToken, 'uid' | 'email'>;
    action: string;
    targetType: string;
    targetId?: string;
    result?: 'success' | 'denied' | 'failure';
    metadata?: Record<string, unknown>;
    request?: Request;
};

const SENSITIVE_KEY = /password|token|secret|private|credential|cookie|link/i;

function sanitize(value: unknown, depth = 0): unknown {
    if (depth > 3) return '[truncated]';
    if (value === null || ['boolean', 'number'].includes(typeof value)) return value;
    if (typeof value === 'string') return value.slice(0, 500);
    if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitize(item, depth + 1));
    if (typeof value === 'object') {
        return Object.fromEntries(Object.entries(value as Record<string, unknown>)
            .filter(([key]) => !SENSITIVE_KEY.test(key))
            .slice(0, 30)
            .map(([key, item]) => [key, sanitize(item, depth + 1)]));
    }
    return String(value).slice(0, 500);
}

export function buildAuditRecord(input: AuditInput) {
    const context = input.request ? requestContext(input.request) : { ip: '', userAgent: '', requestId: '' };
    const salt = process.env.AUDIT_LOG_SALT || process.env.FIREBASE_PROJECT_ID || 'unibyte';
    const ipHash = context.ip
        ? createHash('sha256').update(`${salt}:${context.ip}`).digest('hex').slice(0, 24)
        : '';

    return {
        id: randomUUID(),
        actorUid: input.actor.uid,
        actorEmail: input.actor.email || '',
        action: input.action.slice(0, 120),
        targetType: input.targetType.slice(0, 80),
        targetId: (input.targetId || '').slice(0, 200),
        result: input.result || 'success',
        metadata: sanitize(input.metadata || {}),
        ipHash,
        userAgent: context.userAgent,
        requestId: context.requestId,
        createdAt: Date.now(),
    };
}

export async function writeAuditLog(input: AuditInput) {
    const record = buildAuditRecord(input);
    await getAdminDb().collection('auditLogs').doc(record.id).create(record);
    return record;
}
