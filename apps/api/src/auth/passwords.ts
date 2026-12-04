import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';

export const PASSWORDS = Symbol('PASSWORDS');

export interface Passwords {
  hash(plain: string): Promise<string>;
  verify(hash: string, plain: string): Promise<boolean>;
}

@Injectable()
export class ArgonPasswords implements Passwords {
  hash(plain: string): Promise<string> {
    return argon2.hash(plain);
  }

  verify(hash: string, plain: string): Promise<boolean> {
    return argon2.verify(hash, plain);
  }
}
