import fs from 'fs';
import path from 'path';

export type Exam = {
    year: string;
    university: string;
    drive_id: string;
};

export type ModuleInfo = {
    system: string;
    year: string;
    semester: string;
    module: string;
    exams: Exam[];
};

export const getData = (): ModuleInfo[] => {
    try {
        const dataPath = path.join(process.cwd(), 'src', 'data', 'exams.json');
        return JSON.parse(fs.readFileSync(dataPath, 'utf8')) as ModuleInfo[];
    } catch (e) {
        console.error('Error reading exams data:', e);
        return [];
    }
};

export const getSystems = (): string[] => {
    return Array.from(new Set(getData().map((d) => d.system)));
};

export const getYears = (system: string): string[] => {
    return Array.from(new Set(getData().filter((d) => d.system === system).map((d) => d.year)));
};

export const getSemesters = (system: string, year: string): string[] => {
    return Array.from(new Set(getData().filter((d) => d.system === system && d.year === year).map((d) => d.semester)));
};

export const getModules = (system: string, year: string, semester: string): ModuleInfo[] => {
    return getData().filter((d) => d.system === system && d.year === year && d.semester === semester);
};

export const getModuleExams = (system: string, year: string, semester: string, moduleName: string): ModuleInfo | undefined => {
    return getData().find((d) => d.system === system && d.year === year && d.semester === semester && d.module === moduleName);
};
