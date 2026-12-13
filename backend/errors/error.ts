export class AppError extends Error {
    constructor(
        public readonly statusCode: number,
        message: string,
        name = 'AppError'
    ) {
        super(message);
        this.name = name;
    }
}