import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Item } from '../lib/db';
import { sanitizeImageUrl } from '../utils/format';

interface ItemModalProps {
  editingItem: Item | null;
  loading: boolean;
  onClose: () => void;
  onSave: (fields: Omit<Item, '_id' | 'createdAt'>, editingId: string | null) => Promise<void>;
  onWarning: (message: string) => void;
}

function resizeImageToDataUrl(file: File, maxDim = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('อ่านไฟล์รูปภาพไม่สำเร็จ'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ไม่สามารถประมวลผลรูปภาพได้'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > 145_000) {
          resolve(canvas.toDataURL('image/jpeg', 0.5));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ItemModal({ editingItem, loading, onClose, onSave, onWarning }: ItemModalProps) {
  const [name, setName] = useState(editingItem?.name ?? '');
  const [category, setCategory] = useState<Item['category']>(editingItem?.category ?? 'other');
  const [totalQuantity, setTotalQuantity] = useState(editingItem?.totalQuantity ?? 1);
  const [unit, setUnit] = useState(editingItem?.unit ?? 'ชิ้น');
  const [description, setDescription] = useState(editingItem?.description ?? '');
  const [location, setLocation] = useState(editingItem?.location ?? '');
  const [imageUrl, setImageUrl] = useState(editingItem?.imageUrl ?? '');
  const [status, setStatus] = useState<Item['status']>(editingItem?.status ?? 'active');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loading, onClose]);

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizeImageToDataUrl(file);
      setImageUrl(resized);
    } catch (err) {
      onWarning(err instanceof Error ? err.message : 'อัปโหลดรูปไม่สำเร็จ');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onWarning('กรุณาระบุชื่อสินค้า');
      return;
    }

    if (imageUrl.trim() && !sanitizeImageUrl(imageUrl)) {
      onWarning('ลิงก์รูปภาพต้องขึ้นต้นด้วย https:// เท่านั้น');
      return;
    }

    const availableQuantity = editingItem
      ? Math.max(0, totalQuantity - (editingItem.totalQuantity - editingItem.availableQuantity))
      : totalQuantity;

    await onSave(
      {
        name,
        category,
        totalQuantity,
        availableQuantity,
        unit,
        description,
        location,
        imageUrl: sanitizeImageUrl(imageUrl),
        status,
      },
      editingItem?._id || null,
    );
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={editingItem ? 'แก้ไขข้อมูลพัสดุอุปกรณ์' : 'เพิ่มอุปกรณ์ชิ้นใหม่เข้าระบบ'}
    >
      <div className="modal-content" style={{ maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="modal-header">
          <h3 className="modal-title">
            {editingItem ? 'แก้ไขข้อมูลพัสดุอุปกรณ์' : 'เพิ่มอุปกรณ์ชิ้นใหม่เข้าระบบ'}
          </h3>
          <button type="button" className="close-btn" aria-label="ปิด" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">รูปภาพอุปกรณ์ (อัปโหลดหรือวางลิงก์รูป)</label>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              {sanitizeImageUrl(imageUrl) && (
                <img
                  src={sanitizeImageUrl(imageUrl)}
                  alt="ตัวอย่างรูปอุปกรณ์"
                  style={{
                    width: '64px',
                    height: '64px',
                    objectFit: 'cover',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                  }}
                />
              )}
              <label
                className="btn-sm btn-edit"
                style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
              >
                อัปโหลดรูป
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  style={{ display: 'none' }}
                />
              </label>
              {imageUrl && (
                <button type="button" className="btn-sm btn-delete" onClick={() => setImageUrl('')}>
                  ลบรูป
                </button>
              )}
            </div>
            <input
              type="url"
              className="form-input"
              placeholder="หรือวางลิงก์รูปภาพ https://..."
              value={imageUrl.startsWith('data:') ? '' : imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">ชื่อสินค้า/พัสดุอุปกรณ์</label>
            <input
              type="text"
              className="form-input"
              required
              placeholder="เช่น เอสแดง, คีย์บอร์ดไร้สาย, หนังสือ React 19"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">หมวดหมู่</label>
              <select
                className="form-input"
                value={category}
                onChange={(e) => setCategory(e.target.value as Item['category'])}
              >
                <option value="equipment">อุปกรณ์ (Equipment)</option>
                <option value="tool">เครื่องมือ (Tool)</option>
                <option value="book">หนังสือ (Book)</option>
                <option value="device">อิเล็กทรอนิกส์ (Device)</option>
                <option value="other">อื่นๆ (Other)</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">หน่วยนับ</label>
              <input
                type="text"
                className="form-input"
                placeholder="ชิ้น, เครื่อง, ขวด, เล่ม"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              />
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">จำนวนรวมทั้งหมด</label>
              <input
                type="number"
                className="form-input"
                min={0}
                value={totalQuantity}
                onChange={(e) => setTotalQuantity(Number(e.target.value))}
              />
            </div>

            <div className="form-group">
              <label className="form-label">สถานะการใช้งาน</label>
              <select
                className="form-input"
                value={status}
                onChange={(e) => setStatus(e.target.value as Item['status'])}
              >
                <option value="active">Active (ใช้งานได้ปกติ)</option>
                <option value="maintenance">Maintenance (ส่งซ่อม)</option>
                <option value="discontinued">Discontinued (ยกเลิกการใช้)</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">สถานที่จัดเก็บพัสดุ</label>
            <input
              type="text"
              className="form-input"
              placeholder="เช่น ตู้เย็นชั้น 1, ห้อง IT ชั้น 3"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">รายละเอียดคำอธิบายสินค้า</label>
            <textarea
              className="form-input"
              rows={3}
              placeholder="ระบุสเปกหรือรายละเอียดที่เกี่ยวข้องของสินค้าชิ้นนี้..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex-end" style={{ marginTop: '20px' }}>
            <button type="button" className="btn-sm btn-edit" onClick={onClose}>
              ยกเลิก
            </button>
            <button
              type="submit"
              className="form-submit-btn"
              style={{ width: 'auto', padding: '10px 24px' }}
              disabled={loading}
            >
              บันทึกข้อมูล
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
