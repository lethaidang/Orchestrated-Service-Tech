import { formatNumber } from '../../../shared/lib/format';

export interface BillData {
  code: string;
  /** Mọi mục kiểm tra đều đạt. */
  ready: boolean;
  checks: { ok: boolean; text: string }[];
  qr_data_url: string;
  amount: number;
  /** Nội dung chuyển khoản. */
  description: string;
  bill: {
    customer: string | null;
    subtotal: number;
    /** Phí ship thu chung trong bill; 0 là không có. */
    delivery_fee?: number;
    items: { name: string; qty: number }[];
  };
}

// Dùng nguyên ảnh mẫu Giáng Sinh, chỉ thay phần theo từng đơn. Đổi mẫu khác cùng bố cục thì sửa toạ độ ở đây.
const TEMPLATE_URL = '/brand/bill-christmas.png';
const WIDTH = 864;
const HEIGHT = 1152;
const FONT_FAMILY = '"Be Vietnam Pro", system-ui, sans-serif';
const MIN_FONT_SIZE = 11;
const INK = '#2b1d16';
const RED = '#8f1b1b';

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Cột nền sạch cạnh đó, kéo giãn để che chữ cũ mà vẫn đúng màu và gradient của mẫu. */
  cleanColumn: number;
}

const QR_AREA: Area = { x: 586, y: 144, width: 186, height: 180, cleanColumn: 580 };
const QR_IMAGE = { x: 590, y: 148, size: 178 };
const CUSTOMER_AREA: Area = { x: 140, y: 627, width: 600, height: 30, cleanColumn: 124 };
const DETAIL_AREA: Area = { x: 140, y: 688, width: 630, height: 76, cleanColumn: 124 };
// Hai nửa có cột nền khác nhau để tránh góc bo của khung vàng.
const TOTAL_AREAS: Area[] = [
  { x: 218, y: 840, width: 432, height: 35, cleanColumn: 217 },
  { x: 218, y: 875, width: 432, height: 51, cleanColumn: 226 },
];
const TEXT_X = 150;
const TOTAL_CENTER_X = 434;

type TextPart = [text: string, isBold: boolean];

interface TextLine {
  parts: TextPart[];
  x: number;
  y: number;
  size: number;
  maxWidth: number;
  color?: string;
  isCentered?: boolean;
}

async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** Vẽ một dòng có phần in đậm; dài quá thì tự thu nhỏ chữ. */
function drawLine(context: CanvasRenderingContext2D, line: TextLine) {
  const { parts, x, y, maxWidth, color = INK, isCentered } = line;
  let { size } = line;
  const setFont = (isBold: boolean) => {
    context.font = `${isBold ? 700 : 400} ${size}px ${FONT_FAMILY}`;
  };
  const measure = ([text, isBold]: TextPart) => {
    setFont(isBold);
    return context.measureText(text).width;
  };
  const totalWidth = () => parts.reduce((sum, part) => sum + measure(part), 0);
  while (totalWidth() > maxWidth && size > MIN_FONT_SIZE) size -= 0.5;

  context.fillStyle = color;
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  let left = isCentered ? x - totalWidth() / 2 : x;
  for (const part of parts) {
    const width = measure(part);
    context.fillText(part[0], left, y);
    left += width;
  }
}

/** Vẽ ảnh bill thanh toán: QR, tên khách, món, phí ship, tổng tiền. Không in địa chỉ. */
export async function drawBill({ bill, amount, description, qr_data_url }: BillData): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d')!;
  const [template, qr] = await Promise.all([loadImage(TEMPLATE_URL), loadImage(qr_data_url)]);
  // Không tải được phông thì vẫn vẽ bằng phông hệ thống.
  await Promise.all(
    [400, 700].map((weight) => document.fonts.load(`${weight} 18px "Be Vietnam Pro"`).catch(() => undefined)),
  );
  const cover = ({ x, y, width, height, cleanColumn }: Area) =>
    context.drawImage(template, cleanColumn, y, 1, height, x, y, width, height);
  const money = (value: number) => `${formatNumber(value)} VNĐ`;

  context.drawImage(template, 0, 0, WIDTH, HEIGHT);

  cover(QR_AREA);
  context.imageSmoothingEnabled = false; // giữ cạnh ô QR sắc nét để quét được
  context.drawImage(qr, QR_IMAGE.x, QR_IMAGE.y, QR_IMAGE.size, QR_IMAGE.size);
  context.imageSmoothingEnabled = true;

  cover(CUSTOMER_AREA);
  drawLine(context, {
    parts: [[(bill.customer || '—').toUpperCase(), true]],
    x: TEXT_X,
    y: 642,
    size: 19,
    maxWidth: 600,
  });

  cover(DETAIL_AREA);
  const dishes = bill.items.map((item) => `${item.qty} ${item.name}`).join(', ');
  drawLine(context, {
    parts: [
      ['- Món: ', false],
      [money(bill.subtotal), true],
      [` (${dishes})`, false],
    ],
    x: TEXT_X,
    y: 702,
    size: 17.5,
    maxWidth: 620,
  });
  if (bill.delivery_fee)
    drawLine(context, {
      parts: [
        ['- Phí ship: ', false],
        [money(bill.delivery_fee), true],
      ],
      x: TEXT_X,
      y: 732,
      size: 17.5,
      maxWidth: 620,
    });

  TOTAL_AREAS.forEach(cover);
  const centered = { x: TOTAL_CENTER_X, maxWidth: 430, isCentered: true };
  drawLine(context, {
    ...centered,
    parts: [[`TỔNG THANH TOÁN: ${money(amount)}`, true]],
    y: 858,
    size: 25,
    color: RED,
  });
  drawLine(context, { ...centered, parts: [['Nội dung chuyển khoản:', false]], y: 887, size: 16.5 });
  drawLine(context, { ...centered, parts: [[description, true]], y: 910, size: 17 });

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Không tạo được ảnh bill'))),
      'image/png',
    ),
  );
}
