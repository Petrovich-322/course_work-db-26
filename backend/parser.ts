import { AppError } from './errors/error.js';

export function validateInt(value: unknown, fieldName: string): number {
    const num = Number(value);
    if (!Number.isInteger(num) || num <= 0) {
        throw new AppError(400, `Invalid ${fieldName}: must be a positive integer`, 'ValidationError');
    }
    return num;
}

export function checkInt(value: unknown): number | null {
    const num = Number(value);
    if (!Number.isInteger(num) || num <= 0) {
        return null;
    }
    return num;
}

export function checkString(value: unknown): string | null {
    if (typeof value !== 'string' || value.trim().length <= 0) {
        return null;
    }
    return value.trim();
}

export function validateString(value: unknown, fieldName: string): string {
    if (typeof value !== 'string' || value.trim().length <= 0) {
        throw new AppError(400, `Invalid ${fieldName}: must be not null string`, 'ValidationError');
    }
    return value.trim();
}