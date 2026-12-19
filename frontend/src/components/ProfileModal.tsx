import { useEffect, useState, type FormEvent } from 'react';
import type { AppUser } from '../lib/db';

interface ProfileModalProps {
  user: AppUser;
  loading: boolean;
  onClose: () => void;
  onSave: (fields: { displayName: string; phone: string; department: string }) => Promise<void>;
}

export function ProfileModal({ user, loading, onClose, onSave }: ProfileModalProps) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [phone, setPhone] = useState(user.phone ?? '');
  const [department, setDepartment] = useState(user.department ?? '');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loading, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    await onSave({ displayName, phone, department });
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="ข้อมูลโปรไฟล์ผู้ใช้">
      <div className="modal-content" style={{ maxWidth: '440px' }}>
        <div className="modal-header">
          <h3 className="modal-title">ข้อมูลโปรไฟล์ผู้ใช้</h3>
          <button type="button" className="close-btn" aria-label="ปิด" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">อีเมล</label>
            <input className="form-input" value={user.email} disabled />
          </div>

          <div className="form-group">
            <label className="form-label">ชื่อที่แสดง *</label>
            <input
              className="form-input"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">เบอร์โทรศัพท์ติดต่อ</label>
            <input
              className="form-input"
              type="tel"
              placeholder="เช่น 081-234-5678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">แผนก / สาขา / ชั้นปี</label>
            <input
              className="form-input"
              placeholder="เช่น ฝ่ายไอที, ห้องแล็บชั้น 2"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
          </div>

          <div className="flex-end" style={{ marginTop: '20px' }}>
            <button type="button" className="btn-sm btn-edit" onClick={onClose}>
              ยกเลิก
            </button>
            <button
              type="submit"
              className="form-submit-btn"
              style={{ width: 'auto', padding: '10px 22px' }}
              disabled={loading}
            >
              บันทึกโปรไฟล์
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
