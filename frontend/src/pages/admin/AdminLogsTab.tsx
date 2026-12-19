import { useState } from 'react';
import type { AuditLog } from '../../lib/db';
import { formatDate } from '../../utils/format';

interface AdminLogsTabProps {
  auditLogs: AuditLog[];
}

export function AdminLogsTab({ auditLogs }: AdminLogsTabProps) {
  const [logSearch, setLogSearch] = useState('');

  const filteredLogs = auditLogs.filter((log) => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      log.action.toLowerCase().includes(q) ||
      log.details.toLowerCase().includes(q) ||
      log.performedBy.toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div className="table-toolbar">
        <h3 style={{ fontSize: '16px', fontWeight: 600 }}>
          🪵 บันทึกกิจกรรมระบบ ({filteredLogs.length})
        </h3>
        <input
          type="text"
          className="search-input"
          style={{ maxWidth: '320px' }}
          placeholder="ค้นหากิจกรรม รายละเอียด หรือผู้ดำเนินการ..."
          value={logSearch}
          onChange={(e) => setLogSearch(e.target.value)}
        />
      </div>
      {filteredLogs.length === 0 ? (
        <div className="empty-state">
          <p>ไม่พบบันทึกกิจกรรมที่ตรงกับคำค้นหา</p>
        </div>
      ) : (
        <div className="logs-list">
          {filteredLogs.map((log) => (
            <div key={log._id} className="log-item">
              <div className="log-meta-group">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className={`action-badge ${log.action.toLowerCase().split('_')[0]}`}>
                    {log.action}
                  </span>
                  <span className="log-details">{log.details}</span>
                </div>
                <span className="log-actor">
                  ดำเนินการโดย:{' '}
                  <span style={{ color: 'var(--color-text-primary)', fontWeight: 500 }}>
                    {log.performedBy}
                  </span>
                </span>
              </div>
              <span className="log-date">{formatDate(log.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
