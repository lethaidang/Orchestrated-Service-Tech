import { useEffect, useRef, useState, type FocusEvent } from 'react';
import { errorMessage } from '../../../shared/lib/errors';
import { usePanel } from '../PanelContext';
import { quoteDelivery, suggestPlaces, type DeliveryQuote, type PlaceSuggestion } from './mapApi';

const MIN_QUERY_LENGTH = 3;
const DEBOUNCE_MS = 350;

interface AddressPickerProps {
  currentAddress: string;
  successMessage: string;
  onPick: (quote: DeliveryQuote) => Promise<void>;
}

/** Gõ địa chỉ, chọn gợi ý, rồi máy chủ tính quãng đường và phí ship từ quán. */
export function AddressPicker({ currentAddress, successMessage, onPick }: AddressPickerProps) {
  const { notify } = usePanel();
  const [typed, setTyped] = useState<string | null>(null);
  const [places, setPlaces] = useState<PlaceSuggestion[] | null>(null);
  const [isQuoting, setIsQuoting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastSearch = useRef(0);
  const query = typed ?? currentAddress;

  const closeSuggestions = () => {
    clearTimeout(timer.current);
    lastSearch.current += 1; // bỏ qua kết quả đang chờ
    setPlaces(null);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const search = (text: string) => {
    clearTimeout(timer.current);
    const trimmed = text.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) return closeSuggestions();
    timer.current = setTimeout(async () => {
      const searchId = ++lastSearch.current;
      try {
        const results = await suggestPlaces(trimmed);
        if (searchId === lastSearch.current) setPlaces(results);
      } catch (error) {
        if (searchId === lastSearch.current) notify(errorMessage(error), true);
      }
    }, DEBOUNCE_MS);
  };

  const pick = async (place: PlaceSuggestion) => {
    closeSuggestions();
    setIsQuoting(true);
    notify('Đang tính quãng đường…');
    try {
      await onPick(await quoteDelivery(place));
      setTyped(null);
      notify(successMessage);
    } catch (error) {
      notify(errorMessage(error), true);
    } finally {
      setIsQuoting(false);
    }
  };

  const closeOnLeave = (event: FocusEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget)) closeSuggestions();
  };

  return (
    <div className="co-map-picker" onBlur={closeOnLeave}>
      <input
        className="co-input co-map-search"
        type="search"
        placeholder="Địa chỉ hoặc link Google Maps…"
        aria-label="Tìm địa chỉ giao hàng"
        value={query}
        disabled={isQuoting}
        onChange={(event) => {
          setTyped(event.target.value);
          search(event.target.value);
        }}
        onFocus={() => !places && search(query)}
      />
      {places && (
        <ul className="co-map-suggest">
          {!places.length && <li className="empty">Không tìm thấy địa chỉ phù hợp</li>}
          {places.map((place) => (
            <li
              key={place.place_id}
              tabIndex={0}
              onClick={() => pick(place)}
              onKeyDown={(event) => event.key === 'Enter' && pick(place)}
            >
              <strong>{place.main}</strong>
              <small>{place.secondary}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
