export const SYSTEMS = ['LMD', 'ING'] as const;
export const SUBMISSION_STATUSES = ['pending', 'approved', 'rejected'] as const;

export type SubmissionStatus = typeof SUBMISSION_STATUSES[number];

export type ContributionSubmission = {
    id: string;
    contributorUid: string;
    contributorName: string;
    contributorEmail: string;
    system: string;
    academicYear: string;
    semester: string;
    moduleName: string;
    examYear: string;
    university: string;
    driveId: string;
    driveUrl: string;
    status: SubmissionStatus;
    rejectionReason?: string;
    createdAt: number;
    updatedAt: number;
    reviewedAt?: number;
};

export function cleanText(value: unknown, maxLength = 120) {
    return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, maxLength) : '';
}

export function extractGoogleDriveId(input: unknown) {
    const value = cleanText(input, 500);
    if (!value) return null;

    if (/^[a-zA-Z0-9_-]{10,}$/.test(value)) return value;

    try {
        const url = new URL(value);
        if (!['drive.google.com', 'docs.google.com'].includes(url.hostname)) return null;
        const fileMatch = url.pathname.match(/\/d\/([a-zA-Z0-9_-]+)/);
        const queryId = url.searchParams.get('id');
        return fileMatch?.[1] || queryId || null;
    } catch {
        return null;
    }
}

export function publicDriveUrl(driveId: string) {
    return `https://drive.google.com/file/d/${driveId}/view`;
}
