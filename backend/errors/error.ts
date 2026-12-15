type nameType = 'BusinessConflictError' | 'NotFoundError' | 'ValidationError' | 'PermissionError' | 'AppError'

export class AppError extends Error {
    constructor(
        public readonly statusCode: number,
        message: string,
        name: nameType = 'AppError'
    ) {
        super(message);
        this.name = name;
    }
}