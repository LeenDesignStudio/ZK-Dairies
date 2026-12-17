import { describe, expect, it } from 'vitest';
import { countOf, MAX_EACH, setInBasket } from './basket';

describe('basket', () => {
  it('sets, changes, and removes a product', () => {
    const one = setInBasket({}, 'yogurt', 1);
    const two = setInBasket(one, 'butter', 2);
    expect(countOf(two)).toBe(3);
    expect(setInBasket(two, 'yogurt', 0)).toEqual({ butter: 2 });
  });

  it('stops at the largest quantity an order line accepts', () => {
    expect(setInBasket({}, 'yogurt', 99)).toEqual({ yogurt: MAX_EACH });
  });
});
