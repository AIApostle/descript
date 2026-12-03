import { describe, expect, it } from 'vitest';
import { stripPemBoundaries } from '../components/common/SecretControls';

describe('stripPemBoundaries', () => {
  it('removes PEM boundary lines while preserving key contents', () => {
    expect(
      stripPemBoundaries(
        '-----BEGIN PRIVATE KEY-----\nfirst-line\nsecond-line\n-----END PRIVATE KEY-----'
      )
    ).toBe('first-line\nsecond-line');
  });

  it('leaves plain key contents unchanged', () => {
    expect(stripPemBoundaries('plain-public-key')).toBe('plain-public-key');
  });
});
