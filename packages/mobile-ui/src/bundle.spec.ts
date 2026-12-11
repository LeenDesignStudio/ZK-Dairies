import { describe, expect, it } from 'vitest';
import { appVariant, bundleId } from '../bundle.js';
import { textAlignFor } from './align.js';
import { brand, dark, type as typeScale } from './tokens.js';

describe('mobile kit', () => {
  it('uses the brand green and a large body size', () => {
    expect(brand).toBe('#00803A');
    expect(dark).toBe('#0A4026');
    expect(textAlignFor('en')).toBe('left');
    expect(textAlignFor('ur')).toBe('right');
    expect(typeScale.body).toBeGreaterThanOrEqual(18);
    expect(typeScale.title).toBeGreaterThan(typeScale.body);
  });

  it('gives dev, staging, and production their own bundle ids', () => {
    expect(appVariant(undefined)).toBe('development');
    expect(appVariant('staging')).toBe('staging');
    expect(bundleId('customer', 'development')).toBe('pk.zkpremier.customer.dev');
    expect(bundleId('customer', 'staging')).toBe('pk.zkpremier.customer.staging');
    expect(bundleId('customer', 'production')).toBe('pk.zkpremier.customer');
    expect(bundleId('rider', 'development')).toBe('pk.zkpremier.rider.dev');
    expect(bundleId('rider', 'staging')).toBe('pk.zkpremier.rider.staging');
    expect(bundleId('rider', 'production')).toBe('pk.zkpremier.rider');
  });
});
