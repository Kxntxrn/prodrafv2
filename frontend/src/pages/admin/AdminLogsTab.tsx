import { useState } from 'react';
import { IconFileText, IconSearch } from '../../components/Icons';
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
        <h3 className="inline-icon" style={{ fontSize: '15px', fontWeight: 600 }}>
          <IconFileText size={16} />
          <span className="tabular-nums">บันทึกกิจกรรมระบบ ({filteredLogs.length})</span>
        </h3>
        <div className="search-input-wrap" style={{ maxWidth: '320px' }}>
          <span className="search-input-icon" aria-hidden="true">
            <IconSearch size={16} />
          </span>
          <input
            type="search"
            className="search-input"
            placeholder="ค้นหากิจกรรม รายละเอียด หรือผู้ดำเนินการ..."
            aria-label="ค้นหาบันทึกกิจกรรม"
            value={logSearch}
            onChange={(e) => setLogSearch(e.target.value)}
          />
        </div>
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
                  <span
                    className={`action-badge font-mono ${log.action.toLowerCase().split('_')[0]}`}
                  >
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
              <span className="log-date font-mono">{formatDate(log.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
