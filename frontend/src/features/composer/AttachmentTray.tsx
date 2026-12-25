import { formatFileSize } from '../../shared/lib/format';
import { useObjectUrl } from '../../shared/lib/useObjectUrl';
import type { PendingFile } from './useAttachments';

interface AttachmentTrayProps {
  items: PendingFile[];
  isUploading: boolean;
  onRemove: (item: PendingFile) => void;
}

export function AttachmentTray({ items, isUploading, onRemove }: AttachmentTrayProps) {
  if (!items.length) return null;
  return (
    <div className={`co-tray${isUploading ? ' busy' : ''}`} aria-label="Tệp sẽ gửi">
      {items.map((item) => (
        <div key={item.id} className="co-tray-item">
          <FilePreview file={item.file} />
          <span className="co-tray-name">{item.file.name}</span>
          <small>{formatFileSize(item.file.size)}</small>
          <button
            type="button"
            className="co-tray-x"
            aria-label={`Bỏ ${item.file.name}`}
            hidden={isUploading}
            onClick={() => onRemove(item)}
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

function FilePreview({ file }: { file: File }) {
  const isImage = file.type.startsWith('image/');
  const url = useObjectUrl(isImage ? file : null);
  if (!isImage) return <span className="co-att-ico">📄</span>;
  return url ? <img src={url} alt={file.name} /> : null;
}
