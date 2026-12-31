import { formatFileSize, formatMoney } from '../../shared/lib/format';
import type { Attachment, Message } from '../inbox/types';
import { VoicePlayer } from './VoicePlayer';
import { safeMediaUrl } from './safeMediaUrl';

/** Link ảnh xem được ngay trong khung chat; undefined nếu tệp không phải ảnh. */
function imageUrlOf(attachment: Attachment) {
  const { type, mime = '' } = attachment;
  const isPayment = type === 'payment';
  if (!isPayment && !['image', 'sticker', 'gif'].includes(type ?? '') && !mime.startsWith('image/')) return;
  const url = attachment.url || attachment.payload?.url;
  return safeMediaUrl(
    isPayment ? attachment.image_url || attachment.qr_data_url : url || attachment.image_url,
  );
}

/** Tin chỉ có ảnh, không kèm chữ: hiện nguyên ảnh, không bọc bong bóng. */
export function isImageOnly({ content, transcript, attachments }: Message) {
  return (
    !content?.trim() &&
    !transcript &&
    Array.isArray(attachments) &&
    attachments.length > 0 &&
    attachments.every((item) => item && item.type !== 'payment' && imageUrlOf(item))
  );
}

export function MessageAttachments({ attachments }: { attachments: Message['attachments'] }) {
  // Dữ liệu từ kênh ngoài: có thể không phải mảng hoặc có phần tử rỗng.
  if (!Array.isArray(attachments)) return null;
  return attachments
    .filter(Boolean)
    .map((attachment, index) => <AttachmentView key={attachment.url ?? index} attachment={attachment} />);
}

function AttachmentView({ attachment }: { attachment: Attachment }) {
  const { type, mime = '', name, size, amount, description } = attachment;
  const isPayment = type === 'payment';
  const url = attachment.url || attachment.payload?.url;
  const fileUrl = safeMediaUrl(url);
  const imageUrl = imageUrlOf(attachment);

  if (fileUrl && (type === 'audio' || mime.startsWith('audio/')))
    return <VoicePlayer url={fileUrl} name={name} />;

  if (imageUrl)
    return (
      <>
        <a className="co-att-img" href={imageUrl} target="_blank" rel="noopener">
          <img src={imageUrl} alt={name || (isPayment ? 'Mã QR đặt cọc' : 'Ảnh')} loading="lazy" />
        </a>
        {isPayment && Boolean(amount) && (
          <div className="co-att-cap">
            QR đặt cọc · {formatMoney(amount)}
            {description && ` · ${description}`}
          </div>
        )}
      </>
    );

  if (!fileUrl) return null;
  return (
    <a className="co-att-file" href={fileUrl} target="_blank" rel="noopener">
      <span className="co-att-ico">📄</span>
      <span className="co-att-name">{name || attachment.payload?.name || 'Tệp đính kèm'}</span>
      <small>{formatFileSize(size)}</small>
    </a>
  );
}
