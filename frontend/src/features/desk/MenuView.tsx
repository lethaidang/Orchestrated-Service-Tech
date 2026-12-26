import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../shared/api/client';
import { errorMessage } from '../../shared/lib/errors';
import { formatMoney } from '../../shared/lib/format';
import { DeskHead, EmptyState, ErrorState, LoadingRows } from './DeskParts';

interface StaffMenuItem {
  id: string;
  category: string;
  name: string;
  description: string | null;
  price: number;
  is_active: boolean;
}

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

export function MenuView() {
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const menu = useQuery({
    queryKey: ['desk', 'menu'],
    queryFn: () => api<StaffMenuItem[]>('/api/v1/inbox/menu?all=1'),
  });
  const list = (menu.data ?? []).filter((item) => !search || fold(item.name).includes(fold(search)));
  const categories = [...new Set(list.map((item) => item.category))];
  const soldOut = (menu.data ?? []).filter((item) => !item.is_active).length;

  const toggle = async (item: StaffMenuItem) => {
    setNotice('');
    try {
      await api(`/api/v1/inbox/menu/${item.id}`, { method: 'PATCH', json: { is_active: !item.is_active } });
      setNotice(
        item.is_active
          ? `${item.name}: tạm hết. AI và panel Tích hợp sẽ không đưa món này ra nữa.`
          : `${item.name}: bán lại bình thường.`,
      );
      await menu.refetch();
    } catch (error) {
      setNotice(`${item.name}: ${errorMessage(error)}`);
    }
  };

  return (
    <section className="desk" aria-labelledby="desk-title">
      <DeskHead title="Thực đơn">
        <label className="desk-search">
          <span className="sr-only">Tìm món</span>
          <input
            type="search"
            placeholder="Tìm món…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </DeskHead>
      {!menu.isPending && !menu.isError && (
        <p className="desk-sub">
          {(menu.data ?? []).length} món{soldOut ? `, ${soldOut} món đang tạm hết` : ''}
        </p>
      )}
      <p className="desk-notice" role="status" hidden={!notice}>
        {notice}
      </p>
      {menu.isPending ? (
        <LoadingRows />
      ) : menu.isError ? (
        <ErrorState error={menu.error} onRetry={() => void menu.refetch()} />
      ) : !list.length ? (
        <EmptyState title={search ? 'Không có món nào khớp' : 'Thực đơn đang trống'}>
          {search ? 'Thử gõ tên ngắn hơn.' : 'Liên hệ quản trị để nhập thực đơn cho quán.'}
        </EmptyState>
      ) : (
        <div className="desk-menu">
          {categories.map((category) => (
            <section key={category} className="desk-menu-group" aria-label={category}>
              <h2>{category}</h2>
              <ul>
                {list
                  .filter((item) => item.category === category)
                  .map((item) => (
                    <li key={item.id} className={item.is_active ? undefined : 'is-off'}>
                      <div className="desk-dish">
                        <strong>{item.name}</strong>
                        {item.description && <span>{item.description}</span>}
                      </div>
                      <b className="desk-price">{formatMoney(item.price)}</b>
                      <button
                        type="button"
                        role="switch"
                        className="desk-switch"
                        aria-checked={item.is_active}
                        aria-label={`${item.name}: ${item.is_active ? 'đang bán' : 'tạm hết'}`}
                        onClick={() => void toggle(item)}
                      >
                        <span aria-hidden="true" />
                        {item.is_active ? 'Đang bán' : 'Tạm hết'}
                      </button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
