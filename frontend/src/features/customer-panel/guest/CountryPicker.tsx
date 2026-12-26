import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { COUNTRIES, type Country } from './phone';

/** Dùng ảnh vì Windows không vẽ được cờ emoji, chỉ hiện chữ "VN", "KR". */
function Flag({ code }: { code: string }) {
  return (
    <img
      key={code}
      className="co-flag"
      src={`/flags/${code.toLowerCase()}.svg`}
      alt=""
      width={22}
      height={16}
      decoding="async"
      onError={(event) => {
        event.currentTarget.hidden = true;
      }}
    />
  );
}

interface CountryPickerProps {
  value: string;
  onPick: (code: string) => void;
}

export function CountryPicker({ value, onPick }: CountryPickerProps) {
  const box = useRef<HTMLSpanElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const selected = COUNTRIES.find((country) => country.code === value) ?? COUNTRIES[0];

  useEffect(() => {
    if (!isOpen) return;
    const closeFromOutside = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('click', closeFromOutside);
    return () => document.removeEventListener('click', closeFromOutside);
  }, [isOpen]);

  return (
    <span ref={box} className="co-cc">
      <button
        type="button"
        className="co-cc-btn"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Mã quốc gia: ${selected.name} +${selected.dial} (bấm để đổi)`}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Flag code={selected.code} />
        <span>+{selected.dial}</span>
        <span className="co-cc-caret">▾</span>
      </button>
      {isOpen && (
        <CountryMenu
          selected={selected}
          onPick={(code) => {
            setIsOpen(false);
            onPick(code);
          }}
          onCancel={() => {
            setIsOpen(false);
            box.current?.querySelector('button')?.focus();
          }}
        />
      )}
    </span>
  );
}

interface CountryMenuProps {
  selected: Country;
  onPick: (code: string) => void;
  onCancel: () => void;
}

function CountryMenu({ selected, onPick, onCancel }: CountryMenuProps) {
  const list = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const matches = COUNTRIES.filter(({ name, code, dial }) =>
    `${name} ${code} +${dial}`.toLowerCase().includes(query),
  );

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, []);

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation(); // chỉ đóng danh sách nước, không đóng panel
      onCancel();
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (matches[0]) onPick(matches[0].code);
    }
  };

  return (
    <div className="co-cc-menu">
      <input
        className="co-cc-find"
        type="search"
        placeholder="Tìm nước hoặc mã (vd. Hàn, +82)"
        aria-label="Tìm quốc gia"
        autoFocus
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <div ref={list} className="co-cc-list" role="listbox" aria-label="Mã quốc gia của số điện thoại">
        {matches.map(({ code, name, dial }) => (
          <button
            key={code}
            type="button"
            className="co-cc-opt"
            role="option"
            aria-selected={code === selected.code}
            onClick={() => onPick(code)}
          >
            <Flag code={code} />
            <span className="co-cc-name">{name}</span>
            <span className="co-cc-code">+{dial}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
