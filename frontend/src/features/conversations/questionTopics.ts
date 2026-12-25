const TOPICS: Record<string, string> = {
  payment: 'Thanh toán',
  policy: 'Chính sách huỷ/hoàn cọc',
  near: 'Khoảng cách',
};

const AMENITY_PREFIX = 'amen:';
const AMENITIES: Record<string, string> = {
  parking: 'chỗ đậu xe',
  wifi: 'Wi-Fi',
  breakfast: 'bữa sáng',
  kitchen: 'bếp nấu ăn',
  pool: 'hồ bơi',
  laundry: 'giặt ủi',
  smoking: 'việc hút thuốc',
  heating: 'máy sưởi',
  'air conditioning': 'điều hoà',
  'hot water': 'nước nóng',
  'hair dryer': 'máy sấy tóc',
  TV: 'TV',
  elevator: 'thang máy',
  'EV charging': 'sạc xe điện',
  'motorbike rental': 'thuê xe máy',
  BBQ: 'BBQ',
};

export function questionTopicLabel(topic: string) {
  if (topic.startsWith(AMENITY_PREFIX)) {
    const amenity = topic.slice(AMENITY_PREFIX.length);
    return `Tiện ích: ${AMENITIES[amenity] ?? amenity.replaceAll('_', ' ')}`;
  }
  return TOPICS[topic] ?? 'Khác';
}
