import { getAdminDb, hasFirebaseAdminConfig } from '@/lib/firebase-admin';

export type Exam = {
    year: string;
    university: string;
    drive_id: string;
};

export type ModuleInfo = {
    id?: string;
    system: string;
    year: string;
    semester: string;
    module: string;
    exams: Exam[];
};

export const getData = async (): Promise<ModuleInfo[]> => {
    if (!hasFirebaseAdminConfig()) return [];
    try {
        const snapshot = await getAdminDb().collection('exams').orderBy('createdAt', 'asc').get();
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ModuleInfo));
    } catch (e) {
        console.error('Error reading exams data from Firestore:', e);
        return [];
    }
};

export const getSystems = async (): Promise<string[]> => {
    const data = await getData();
    return Array.from(new Set(data.map((d) => d.system)));
};

export const getYears = async (system: string): Promise<string[]> => {
    const data = await getData();
    return Array.from(new Set(data.filter((d) => d.system === system).map((d) => d.year)));
};

export const getSemesters = async (system: string, year: string): Promise<string[]> => {
    const data = await getData();
    return Array.from(new Set(data.filter((d) => d.system === system && d.year === year).map((d) => d.semester)));
};

export const getModules = async (system: string, year: string, semester: string): Promise<ModuleInfo[]> => {
    const data = await getData();
    return data.filter((d) => d.system === system && d.year === year && d.semester === semester);
};

export const getModuleExams = async (system: string, year: string, semester: string, moduleName: string): Promise<ModuleInfo | undefined> => {
    const data = await getData();
    return data.find((d) => d.system === system && d.year === year && d.semester === semester && d.module === moduleName);
};
