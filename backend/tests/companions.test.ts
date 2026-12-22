import { describe, expect, it } from 'vitest';
import { missingCompanions, type Companion } from '../src/svc/customer/companions.js';

describe('accompanying guests ID photos', () => {
  it('requires both CCCD sides or the passport page for every extra guest', () => {
    const list: Companion[] = [
      { idx: 2, id_type: 'cccd', id_front: { file_id: 'a' }, id_back: null },
      { idx: 3, id_type: 'passport', id_front: null, id_back: null },
      { idx: 4, id_type: 'cccd', id_front: { file_id: 'b' }, id_back: { file_id: 'c' } },
    ];
    expect(missingCompanions(list)).toEqual(['ảnh mặt sau CCCD khách 2', 'ảnh hộ chiếu khách 3']);
  });
  it('nothing extra is needed for a single guest', () => {
    expect(missingCompanions([])).toEqual([]);
  });
});
