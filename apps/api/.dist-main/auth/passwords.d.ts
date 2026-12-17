export declare const PASSWORDS: unique symbol;
export interface Passwords {
    hash(plain: string): Promise<string>;
    verify(hash: string, plain: string): Promise<boolean>;
}
export declare class ArgonPasswords implements Passwords {
    hash(plain: string): Promise<string>;
    verify(hash: string, plain: string): Promise<boolean>;
}
//# sourceMappingURL=passwords.d.ts.map